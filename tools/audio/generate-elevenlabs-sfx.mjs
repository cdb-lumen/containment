import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer } from 'vite';

const OUT_DIR = path.resolve('public/assets/audio/sfx');
const RECEIPT_PATH = path.resolve('artifacts/audio-redesign-sample/stage2-budget-receipt.json');
const SAFETY_FLOOR_CREDITS = 1500;
const MAX_CONCURRENCY = 2;

function parseArgs(argv) {
  let tierFilter = 'all';
  let keyFile = '';
  const forceIds = new Set();
  for (const arg of argv) {
    if (arg.startsWith('--tier=')) {
      tierFilter = arg.slice(7).trim();
    } else if (arg.startsWith('--key-file=')) {
      keyFile = arg.slice(11).trim();
    } else if (arg.startsWith('--force=')) {
      for (const id of arg.slice(8).split(',')) {
        const trimmed = id.trim();
        if (trimmed) forceIds.add(trimmed);
      }
    }
  }
  return { tierFilter, forceIds, keyFile };
}

async function resolveApiKey(keyFile) {
  const filePath = keyFile || (process.env.ELEVENLABS_API_KEY_FILE ?? '').trim();
  if (filePath) {
    const apiKey = (await fs.readFile(path.resolve(filePath), 'utf8')).trim();
    if (!apiKey) throw new Error(`ElevenLabs key file is empty: ${filePath}`);
    return apiKey;
  }
  const envKey = (process.env.ELEVENLABS_API_KEY ?? '').trim();
  if (envKey) return envKey;
  throw new Error('Missing ElevenLabs API key: pass --key-file=<path> or set ELEVENLABS_API_KEY / ELEVENLABS_API_KEY_FILE.');
}

async function getSubscription(apiKey) {
  const res = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
    headers: { 'xi-api-key': apiKey },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Subscription API failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return JSON.parse(text);
}

async function existsNonEmpty(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.size > 1024;
  } catch {
    return false;
  }
}

async function generateClipWithRetry(apiKey, spec) {
  const url = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128';
  let omitModelId = false;

  for (let attempt = 0; attempt < 4; attempt++) {
    const body = {
      text: spec.prompt,
      duration_seconds: spec.durationSeconds,
      prompt_influence: spec.promptInfluence,
      loop: !!spec.loop,
      ...(omitModelId ? {} : { model_id: 'eleven_text_to_sound_v2' }),
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length <= 1024) {
        throw new Error(`Unexpectedly small audio buffer (${buf.length} bytes) for ${spec.id}`);
      }
      return buf;
    }

    const errText = await res.text();
    if (!omitModelId && (res.status === 400 || res.status === 422) && errText.toLowerCase().includes('model_id')) {
      omitModelId = true;
      continue;
    }

    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      const waitMs = 1500 * 2 ** attempt;
      console.warn(`[retry] ${spec.id} HTTP ${res.status}; waiting ${waitMs}ms...`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }

    throw new Error(`Sound generation failed for ${spec.id} (${res.status}): ${errText.slice(0, 400)}`);
  }

  throw new Error(`Exhausted retries for ${spec.id}`);
}

async function loadCatalog() {
  const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false },
    logLevel: 'error',
  });
  try {
    const mod = await server.ssrLoadModule('/src/game/audio/sfxCatalog.ts');
    return mod.ALL_SFX_CLIPS;
  } finally {
    await server.close();
  }
}

async function main() {
  const { tierFilter, forceIds, keyFile } = parseArgs(process.argv.slice(2));
  const apiKey = await resolveApiKey(keyFile);

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.mkdir(path.dirname(RECEIPT_PATH), { recursive: true });

  const allClips = await loadCatalog();
  const tiers = tierFilter === 'all' ? [1, 2, 3, 4] : tierFilter.split(',').map((n) => Number(n.trim()));

  const startSub = await getSubscription(apiKey);
  const startUsed = Number(startSub.character_count);
  const characterLimit = Number(startSub.character_limit);
  let remainingCredits = characterLimit - startUsed;

  console.log(`ElevenLabs tier=${startSub.tier} | starting remaining=${remainingCredits} / ${characterLimit}`);
  if (remainingCredits < SAFETY_FLOOR_CREDITS) {
    throw new Error(`Aborting: remaining credits (${remainingCredits}) below safety floor (${SAFETY_FLOOR_CREDITS}).`);
  }

  const tierSummaries = [];
  let totalGenerated = 0;
  let totalSkipped = 0;

  for (const tier of tiers) {
    const clips = allClips.filter((c) => c.tier === tier);
    if (!clips.length) continue;

    const tierStartSub = await getSubscription(apiKey);
    const tierStartUsed = Number(tierStartSub.character_count);
    remainingCredits = characterLimit - tierStartUsed;
    if (remainingCredits < SAFETY_FLOOR_CREDITS) {
      throw new Error(`Safety floor reached before Tier ${tier}: remaining=${remainingCredits}`);
    }

    const pending = [];
    let skipped = 0;
    for (const clip of clips) {
      const outPath = path.join(OUT_DIR, `${clip.id}.mp3`);
      if (!forceIds.has(clip.id) && (await existsNonEmpty(outPath))) {
        skipped++;
      } else {
        pending.push(clip);
      }
    }
    totalSkipped += skipped;

    console.log(`\n=== Tier ${tier}: ${pending.length} to generate, ${skipped} cached ===`);
    let estimatedSpent = 0;
    let generated = 0;
    let abortedForSafety = false;
    let nextIdx = 0;

    async function worker() {
      while (true) {
        if (abortedForSafety) return;
        const idx = nextIdx++;
        if (idx >= pending.length) return;
        const spec = pending[idx];
        const estCost = Math.ceil(spec.durationSeconds * 20);
        if (remainingCredits - estimatedSpent - estCost < SAFETY_FLOOR_CREDITS) {
          abortedForSafety = true;
          console.error(`[abort] Safety floor (${SAFETY_FLOOR_CREDITS}) would be breached by ${spec.id}`);
          return;
        }
        estimatedSpent += estCost;
        const buf = await generateClipWithRetry(apiKey, spec);
        const outPath = path.join(OUT_DIR, `${spec.id}.mp3`);
        await fs.writeFile(outPath, buf);
        generated++;
        totalGenerated++;
        console.log(`  [${generated}/${pending.length}] ${spec.id}.mp3 (${spec.durationSeconds}s, ${buf.length} B)`);
      }
    }

    if (pending.length > 0) {
      await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENCY, pending.length) }, () => worker()));
      await new Promise((r) => setTimeout(r, 2000));
    }

    const tierEndSub = await getSubscription(apiKey);
    const tierEndUsed = Number(tierEndSub.character_count);
    remainingCredits = characterLimit - tierEndUsed;
    const measuredCredits = tierEndUsed - tierStartUsed;

    tierSummaries.push({
      tier,
      totalInTier: clips.length,
      generated,
      skipped,
      estimatedCredits: estimatedSpent,
      measuredCredits,
      remainingCredits,
    });
    console.log(
      `=== Tier ${tier} complete: generated=${generated}, skipped=${skipped}, measuredCredits=${measuredCredits}, remaining=${remainingCredits} ===`
    );

    if (abortedForSafety) {
      throw new Error(`Aborted in Tier ${tier} to protect ${SAFETY_FLOOR_CREDITS} credit floor.`);
    }
  }

  const endSub = await getSubscription(apiKey);
  const endUsed = Number(endSub.character_count);
  const receipt = {
    generatedAt: new Date().toISOString(),
    tier: String(endSub.tier ?? 'free'),
    characterLimit,
    startUsed,
    endUsed,
    totalMeasuredCreditsSpent: endUsed - startUsed,
    remainingCredits: characterLimit - endUsed,
    totalCatalogClips: allClips.length,
    totalGenerated,
    totalSkipped,
    tierSummaries,
  };

  await fs.writeFile(RECEIPT_PATH, JSON.stringify(receipt, null, 2));
  console.log('\nStage 2 budget receipt saved:', JSON.stringify(receipt, null, 2));
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
