# GP-CAM2 desktop camera review

Keep the baseline camera from `f048a9b6`. The combined proposal lowered the largest camera step from 2.804 to 1.834 world units, but increased stationary camera travel from 156.888 to 172.080 world units and reversals from 270 to 321. The walking and strafing p95 screen-centre distance changed by less than one pixel across the pooled sample.

- **Offset easing (a).** On its own, it reduced the maximum step in Diagnostic Gallery from 2.804 to 0.770 world units. Across the six rooms, it increased stationary travel by 13.2%, p95 acceleration by 6.2%, and reversals by 23.7%.
- **Inset blending (b).** On its own, it left walking and strafing p95 centre distance identical in every room. It added four reversals each in Armory and Diagnostic Gallery and raised pooled p95 acceleration by 0.5%. Stationary travel rose by 0.433 world units across the six rooms.

## Replay

A is the checked-out baseline. B applies the patch from `add55dcb` in full. Variants a and b apply just the offset easing and inset blending respectively. A and B each reproduced every recorded field exactly over two independent runs.

The replay used Chromium, a 1280 × 720 desktop viewport, seed 1729, and the Breacher rig. Fresh browser contexts entered each room through the combat fixture. Native keyboard and mouse events drove 120 idle ticks, eight 24-tick walk legs with opposite-direction pairs, two 30-tick aimed strafes, five pointer swings six ticks apart, one primary-fire tick, an 18-tick dash segment, and 180 idle ticks. Each step advanced 1000/60 ms. The probe paused background animation frames after native gameplay became ready and skipped raw scene draw submissions during sampling. Enemies remained active, and fixture invulnerability kept the full recording available in every room.

Camera steps and travel are in world units, acceleration in world units per second squared, and screen distances and HUD margins in CSS pixels. Stationary travel and absolute zoom travel count adjacent ticks with a stationary marine and mouse, excluding the fire tick. A reversal is a negative dot product between meaningful velocity samples at most 30 ticks apart, with a minimum speed of 0.05 world units per second. Walking p95 includes the strafe segments. HUD distance uses the renderer's full marine envelope against the safe viewport. Outside area uses the playable AABB. Total rows pool tick samples for percentiles, sum travel and reversals, and take the extrema for guard metrics.

The replay samples one seed, viewport, rig and input path. Native mouse projection depends on the camera, so identical input can change world-space aim between variants. Screen-centre distance is a tracking proxy. This probe does not measure display latency or GPU frame rate.

## Results

Room | variant | max step | p95 accel | idle travel | reversals | idle zoom travel | center p50 | center p95 | walk p95 | HUD min | AABB max %
--- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---:

awakening-bay | A | 0.500 | 77.885 | 8.515 | 12 | 0.014 | 215.186 | 411.720 | 298.940 | 48.115 | 0.000
awakening-bay | B | 0.498 | 50.450 | 8.882 | 10 | 0.011 | 201.917 | 410.850 | 300.275 | 63.009 | 0.000
awakening-bay | a | 0.498 | 50.450 | 8.882 | 10 | 0.011 | 201.917 | 410.850 | 300.275 | 63.009 | 0.000
awakening-bay | b | 0.500 | 77.885 | 8.515 | 12 | 0.014 | 215.186 | 411.720 | 298.940 | 48.115 | 0.000
armory | A | 1.834 | 1799.959 | 56.980 | 35 | 1.138 | 384.414 | 474.236 | 511.187 | 8.314 | 17.720
armory | B | 1.834 | 1800.000 | 57.413 | 37 | 1.171 | 384.284 | 474.236 | 511.187 | 8.314 | 17.720
armory | a | 1.834 | 1799.992 | 56.615 | 35 | 1.171 | 384.284 | 474.236 | 511.187 | 8.314 | 17.720
armory | b | 1.834 | 1799.992 | 57.680 | 39 | 1.138 | 384.414 | 474.236 | 511.187 | 8.314 | 17.720
infested-workshop | A | 1.343 | 1796.273 | 14.512 | 67 | 0.547 | 388.533 | 502.684 | 526.506 | 52.415 | 7.000
infested-workshop | B | 1.742 | 2208.282 | 24.652 | 76 | 0.716 | 384.284 | 505.709 | 525.721 | 22.012 | 7.000
infested-workshop | a | 1.742 | 2306.895 | 30.966 | 95 | 0.842 | 384.284 | 505.709 | 525.721 | 22.012 | 7.000
infested-workshop | b | 1.342 | 1852.726 | 14.246 | 67 | 0.547 | 388.533 | 502.684 | 526.506 | 52.415 | 7.000
residential-gallery | A | 0.522 | 1902.130 | 31.664 | 94 | 0.428 | 116.907 | 255.574 | 276.201 | 8.000 | 0.189
residential-gallery | B | 0.500 | 2035.038 | 35.960 | 116 | 0.424 | 120.432 | 262.451 | 277.441 | 8.000 | 0.158
residential-gallery | a | 0.500 | 2035.038 | 35.960 | 116 | 0.424 | 120.432 | 262.451 | 277.441 | 8.000 | 0.158
residential-gallery | b | 0.522 | 1902.130 | 31.664 | 94 | 0.428 | 116.907 | 255.574 | 276.201 | 8.000 | 0.189
transmission-chamber | A | 0.500 | 518.430 | 16.710 | 5 | 0.220 | 276.807 | 513.259 | 535.189 | 8.000 | 0.000
transmission-chamber | B | 0.500 | 450.574 | 16.727 | 5 | 0.220 | 290.576 | 510.474 | 533.568 | 8.000 | 0.000
transmission-chamber | a | 0.500 | 450.574 | 16.727 | 5 | 0.220 | 290.576 | 510.474 | 533.568 | 8.000 | 0.000
transmission-chamber | b | 0.500 | 518.430 | 16.710 | 5 | 0.220 | 276.807 | 513.259 | 535.189 | 8.000 | 0.000
diagnostic-gallery | A | 2.804 | 2006.137 | 28.506 | 57 | 1.211 | 393.600 | 543.012 | 569.936 | 15.980 | 9.990
diagnostic-gallery | B | 0.879 | 1578.994 | 28.445 | 77 | 1.095 | 393.600 | 537.011 | 569.687 | 15.956 | 9.990
diagnostic-gallery | a | 0.770 | 1253.547 | 28.445 | 73 | 1.095 | 393.600 | 537.011 | 569.687 | 15.956 | 9.990
diagnostic-gallery | b | 2.804 | 2044.547 | 28.506 | 61 | 1.211 | 393.600 | 543.012 | 569.936 | 15.980 | 9.990
Total | A | 2.804 | 1707.520 | 156.888 | 270 | 3.558 | 277.442 | 486.921 | 525.644 | 8.000 | 17.720
Total | B | 1.834 | 1800.000 | 172.080 | 321 | 3.638 | 282.742 | 486.045 | 525.513 | 8.000 | 17.720
Total | a | 1.834 | 1813.113 | 177.595 | 334 | 3.763 | 282.742 | 486.045 | 525.513 | 8.000 | 17.720
Total | b | 2.804 | 1716.588 | 157.321 | 278 | 3.558 | 277.442 | 486.921 | 525.644 | 8.000 | 17.720

## Final verification

The final production build passed TypeScript checking and Vite bundling. The final six-room replay matched the original baseline trace byte for byte, so every final metric is the corresponding A value.

The first production capture exposed a pre-existing Armory staging mismatch. The packer ranked points with a generic clearance radius, while the post-spawn guard checked the scaled body. The capture fixture now checks each point against the scheduled family and elite body's gameplay radius before spawning. A rerun verified eight frames each for Infested Workshop and Armory with the original guards. Both sheets were inspected at their native size and with 480 × 270 cells.
