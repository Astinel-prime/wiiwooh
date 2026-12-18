# Device

- Phone: Samsung Galaxy A56
- Android: Android 17 (One UI 9.0)
- Chrome: 159.0.8154.112

# Orientation

Screen stayed in portrait the whole time. Held the phone physically in portrait with the top pointing up/away from me.

# Readings

| Movement | beta | gamma |
| --- | ---: | ---: |
| neutral | 5.3 | -2.7 |
| left | 2.2 | 6.6 |
| right | -0.4 | 7.8 |
| forward | 65.1 | -12.7 |
| back | 99.2 | -2.8 |

# Swing

From the recording between 10 and 20 seconds:

- rotA: -301 around 0:17 (positive peak 225 around 0:16)
- rotB: -221 around 0:18 (positive peak 140 around 0:12)
- rotG: 449 around 0:18 (negative peak -241 around 0:13)

# Certificate steps on Android

WhatsApp refused to install the certificate directly and said to use Settings. I saved the file to Downloads, then went to Settings -> Security and privacy -> More security settings -> Install from device storage -> CA certificate. Tapped "Install anyway" on the warning, entered my PIN, and selected the file.

# Notes

- Page loaded over HTTPS at 192.168.31.137 with the lock icon.
- Secure context: true
- Status: no permission needed (no motion prompt showed up).
- Difference from SETUP.md: had to install the CA certificate manually through Samsung Settings because WhatsApp blocked direct install.