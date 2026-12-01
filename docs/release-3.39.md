# KTD 3.39 — additional corrections

This release addresses the thirty additional corrections after 3.38. The ordinary shoulder-camera calculation, Story identities and assignments, guard indicators, existing premium collections and unrelated mission rules are retained. Stair traversal has its own confined-space camera orientation.

| Feedback | Result |
| --- | --- |
| 1. Announcements | Each country pages its own fictional citizens. Michael Bennett is exclusive to England. New names are spoken as well as captioned. |
| 2. Female latex | Open V zipper and fitted chest neckline; the closed turtleneck is removed from this outfit. |
| 3. Signs | Romanian and Luganda service and direction lines appear below English. |
| 4. Stairs | Walk onto the landing, traverse connected flights and turn naturally. Public floors occupy continuous relative heights while the stairwell is visible. Floor openings and a top ceiling replace the sky gap. |
| 5. Cameras | Hall cameras require a real supporting wall and are excluded from outside and rear lift-shaft positions. |
| 6. Russia | Both far side hallways have glass ends; buildings and streetlamps remain visible from every public floor. |
| 7. Hospital card | Nhalewick / Default Hospital. |
| 8. Office exit | A warned clinician checks the doorway again when the player approaches, walks aside and holds the clear position while the player exits. |
| 9. Stirring | The recorded spoon loop has a pitch-preserving tempo adjustment. Spoon movement uses the audio playback clock. |
| 10. Run | The touchscreen Run toggle survives lift selection, cancellation and floor arrival. |
| 11, 17, 28. N95 | Flatter cup, higher nose fit and ear loops fitted to the actual rig. Fitting uses Head coordinates; accessories inherit the head bone through turns and mixing. |
| 12. Boots | Regular female outfits retain their original native boots; the upgrade’s box soles no longer cover them. Upgrade movement effects remain. |
| 13. Hidden accomplices | Selected hidden actors remain dormant until all security guards are defeated. Hidden actors never receive map tracking, even when moving. Guard tracking and ordinary optional accomplice tracking remain. The search cue requires Helpful Guidance. |
| 14. Flashlight | Closed forward grip, supported arm, thumb above the handle, and a hand-bone attachment through movement. |
| 15. Glass witnesses | Staged passing patients count as witnesses through clear office glazing. Privacy glazing blocks that outside sightline; patients entering the room still expose ongoing mixing. |
| 16. Journal | KTD Evidence Journal records the discovered Room 301 assignment, collected access/ID evidence, photographs and covert recordings. |
| 18. Guidance | It stays available during the first four Story assignments; Russia onward disables it automatically with a notice. Premature legacy automatic disabling is migrated. Manual settings remain available. |
| 19. Travel | Routes advance to the adjacent country, including replays and previously completed destinations. Menus, flight destination and the assignment loaded after arrival agree. |
| 20. Lighting | America and England receive a higher normal ambient level. Other countries’ lighting levels and the outage path are retained. |
| 21. Visitor | Entry waits until five full game-clock seconds after the doctor’s visible fall settles. Door-close and lock windows remain independent. |
| 22. Red dot | The detached emergency sphere ahead of the player is removed. Security head and map indicators are retained. |
| 23. Rescue escape | A resisting doctor must physically cross into the open elevator cabin before escape is registered. |
| 24. Key theft | The basement key belongs to a fast-patrolling security guard. Distract / Talk and Snatch Basement Key are separate choices; theft still requires a crouched, unseen approach. The separate theatre key remains a different objective. |
| 25. Mask label | The green gameplay status label is removed. Mask controls and protection remain. |
| 26. Purchases | Successful equipment and premium purchases play a short coin cue, including in paused menus. Previewing, cancellation and failed purchases do not trigger it. |
| 27. Regular fabric | Clothing keeps its existing geometry, colours and base textures; packed roughness/metalness maps no longer make regular garments resemble latex. Premium materials are separate. |
| 29. Collection | Five female premiums, including the brown overcoat, black turtleneck, denim knee skirt, tights, gloves, sunglasses and low pointed heels. The male collection remains five. |
| 30. Staff | Staff walk at normal speeds and their walk-cycle rate matches their movement. Ordinary player locomotion keeps its prior rate. |

New country-specific patient pages use device speech: browser speech synthesis on the web and native Text-to-Speech in the Android/iOS wrappers. Existing recorded announcements and dialogue remain in place. Pronunciation and voice availability depend on the device. No new paid voice generation is included.

Sign terminology references: [Luganda/Lusoga/Lugwere Commission medical terminology](https://www.lugandalusogalugwerecommission.com/files/ebigambo_2Bebyekikugu_2Bacalan.pdf), [Ennyimba Luganda dictionary — lift](https://ennyimba.ug/tools/luganda-dictionary?q=lift), and [Romanian accessibility signage](https://ase.ro/app/uploads/2025/01/Harta_accesibilitatii.pdf). The stirring derivative retains its [original CC0 source credit](../public/audio/coffee-stir-v339.LICENSE.txt).

Verification completed for this release:

- All 630 unit tests passed, including actual animated-rig fitting, all twenty stair treads, country pages, progression, hidden actors and visitor timing.
- All 13 desktop browser checks passed. The ten-country render sweep covers camera placement, lighting, translated signs and Russia's exterior on every public floor.
- All 12 iPhone-layout WebKit checks passed; the desktop-only ten-country sweep is intentionally skipped in this configuration.
- All four targeted iPad-layout WebKit checks passed: the full thirty-second mask/mixing pose, lift Run toggle, moving flashlight grip and stairs. After the final confined-space camera adjustment, staircase checks passed again on desktop, iPhone and iPad layouts.
- The Android debug APK and iOS Simulator app compiled successfully at version 3.39.0, build 3039000. Hash verification matched 1,791 files in each package, including all 1,736 recorded Story voice files, 38 interior images, 12 equipment images, both stirring assets and the production HTML/entry/CSS.
- The GitHub Pages production build and `git diff --check` passed.

Local reports, rendered previews and native/deployment hash checks are in `artifacts/revision339/`. Browser device emulation and native compilation were performed; these results do not represent physical-device testing.
