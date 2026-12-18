\# Android Chrome Motion Sensor Report — `motorola edge 70`



\- \*\*GitHub:\*\* `@yugpatni2612-bit`

\- \*\*Phone:\*\* motorola edge 70 (`Build/A171WRH.35-24`)

\- \*\*Android Version:\*\* Android 17

\- \*\*Chrome Version:\*\* `158.0.8127.44`

\- \*\*Test URL:\*\* `https://10.160.63.122:5173/motion-test.html`

\- \*\*Secure Context:\*\* `true`

\- \*\*Permission Status:\*\* `orientation: granted, motion: granted`



\## Readings per Movement



| Movement | `beta` | `gamma` | `rotA` | `rotB` | `rotG` | Events (`orient` / `motion`) |

| --- | ---: | ---: | ---: | ---: | ---: | --- |

| Neutral | 1.7 | -2.8 | 6 | -5 | -19 | `1803` / `3487` |

| Tilt Left | -1.0 | 80.5 | 44 | -50 | -38 | `3811` / `8525` |

| Tilt Right | -0.4 | -81.7 | 18 | -2 | -53 | `4069` / `8861` |

| Tilt Forward | -78.9 | -14.7 | 2 | 0 | 5 | `4427` / `9267` |

| Tilt Back | 76.0 | 0.2 | -18 | -25 | 2 | `4638` / `9503` |

| Additional Tilt (Right/Side) | 7.4 | -64.1 | -4 | -1 | -1 | `6229` / `11883` |

| Additional Tilt (Left/Side) | 11.5 | 43.1 | -3 | -4 | -3 | `6064` / `11673` |



\*Peak `rot` magnitudes observed across captured screenshots:\* `rotA`: `44`, `rotB`: `-50`, `rotG`: `-53` (if you saw higher peaks during a fast swing in your screen recording, feel free to add them here).



\## Setup \& Certificate Notes



1\. \*\*Windows Node.js:\*\* MSYS2 `nodejs` failed on startup with `Cannot find module '@rolldown/binding-win32-x64-gnu'`. Installing the official Windows Node.js `.msi` and running `npm ci` again resolved it.

2\. \*\*CA Root Path:\*\* `mkcert -CAROOT` pointed to `C:\\Users\\Yug\\AppData\\Local\\mkcert` (`AppData` is hidden by default in Windows File Explorer). Only `rootCA.pem` was copied to the phone.

3\. \*\*Android 17 Certificate Install:\*\* Installed `rootCA.pem` via \*\*Settings → Security \& privacy → More security \& privacy → Encryption \& credentials → Install a certificate → CA certificate\*\*.

4\. \*\*Network / Hotspot:\*\* The home Wi-Fi (`192.168.1.8`) returned `ERR\_ADDRESS\_UNREACHABLE` on Chrome. Switching the laptop to the phone's hotspot (\*\*Epoch\*\*, IP `10.160.63.122`), regenerating the certificate with `mkcert`, and restarting `npm run dev` allowed the page to load with `Secure context: true`.

5\. \*\*Permissions:\*\* No extra pop-up blocked access; after tapping \*\*Enable Motion\*\*, status reported `orientation: granted, motion: granted`.

