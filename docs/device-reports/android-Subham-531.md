# Android Chrome motion sensor report

## Device
- Phone: Samsung Galaxy A23 (SM-A235F/DS)
- Android: 14
- Chrome: 158.0.8127.44

## Test setup
- Date: 18 December 2026
- URL opened: https://192.168.254.99:5173/motion-test.html
- Orientation: landscape
- Secure context: true
- Permission prompt: after tapping Enable Motion, status showed orientation: granted, motion: granted.

## Orientation readings
I held the phone in landscape and tilted it left, right, forward and back. The values changed continuously during the recording. In the stable neutral part at the end, beta was about 1.6 to 2.3 and gamma was about -75.9 to -86.7. During tilting, beta moved away from this neutral range and gamma also changed, which shows both values respond to movement in landscape.

| Movement | beta | gamma |
| --- | ---: | ---: |
| Neutral | about 1.6 to 2.3 | about -75.9 to -86.7 |
| Tilt left/right/forward/back | changed from neutral during recording | changed from neutral during recording |

## Swing peaks
Largest values I saw in the recording:
- rotA: -78
- rotB: -146
- rotG: 31

## Certificate steps
1. Installed mkcert on my Mac and ran `mkcert -install`.
2. Created a certificate for localhost, 127.0.0.1 and my Mac LAN IP 192.168.254.99 in the repo `certs/` folder.
3. I first sent `rootCA.pem` to my phone, but opening it showed that CA certificates must be installed in Settings, and the file was not saved in Downloads. One download also failed.
4. I served the file from my Mac Downloads folder on the local network and downloaded it again as `rootCA.crt`.
5. On Android I searched Settings for "CA certificate", then used Install certificate, CA certificate, Install anyway, and selected the downloaded file.
6. I ran `npm run dev` on the Mac and opened the motion-test page on my phone. Secure context showed true and motion values changed.

## Notes
- The Android certificate step was different from simply tapping the .pem file. It had to be installed from Settings search.
- The recording is attached to the PR description and is not committed.