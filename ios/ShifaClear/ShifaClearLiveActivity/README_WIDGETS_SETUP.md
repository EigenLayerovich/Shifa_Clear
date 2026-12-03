# ShifaClear Dynamic Island Live Activities & Apple Watch Ultra 2 Complications (Xcode Setup)

## 1. Enable iPhone 17 Pro Max Dynamic Island Live Activity (60 Seconds)
1. Open `ios/ShifaClear/ShifaClear.xcodeproj` in Xcode.
2. **File → New → Target...** → **iOS** → **Widget Extension** → Name: `ShifaClearLiveActivity` → check **Include Live Activity** → **Finish**.
3. Delete Xcode's placeholder widget `.swift` files inside `ShifaClearLiveActivity`.
4. Add both files from `ios/ShifaClear/ShifaClearLiveActivity/`:
   - `ShifaSplitActivityAttributes.swift` → check **BOTH** `ShifaClear` (iOS App) AND `ShifaClearLiveActivity` targets!
   - `ShifaSplitLiveActivityWidget.swift` → check `ShifaClearLiveActivity` target ONLY.
5. In the main **`ShifaClear`** target's `Info.plist`, ensure **`Supports Live Activities` (`NSSupportsLiveActivities`) = `YES`** (already added!).
6. Run on your **iPhone 17 Pro Max** — tap **"Start 4h Split Timer"** on any timing conflict (e.g. Case 2 Euthyrox → Caltrate) and lock your screen or swipe home to watch the live countdown animate in the **Dynamic Island**!

## 2. Add Apple Watch Ultra 2 Modular Ultra Complication (60 Seconds)
1. **File → New → Target...** → **watchOS** → **Widget Extension** → Name: `ShifaClearWatchWidget` → embed in `ShifaClearWatch` → **Finish**.
2. Replace Xcode's placeholder file with `ios/ShifaClear/ShifaClearWatchWidget/ShifaWatchComplication.swift` (checked for `ShifaClearWatchWidget` target only).
3. On your **Apple Watch Ultra 2**, long-press the **Modular Ultra** watch face → **Edit** → choose **ShifaClear 4h Split & ID** in any circular, corner, or center rectangular slot!
