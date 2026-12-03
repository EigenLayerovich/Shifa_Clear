#if canImport(ActivityKit) && canImport(WidgetKit)
import ActivityKit
import SwiftUI
import WidgetKit

/// iPhone 17 Pro Max Dynamic Island & Lock Screen Live Activity Widget for ShifaClear's
/// 4-Hour Safe Medication Separation Countdown (e.g. Euthyrox -> Caltrate D3).
@main
struct ShifaClearLiveActivityBundle: WidgetBundle {
    var body: some Widget {
        ShifaSplitLiveActivityWidget()
    }
}

struct ShifaSplitLiveActivityWidget: Widget {
    private let teal = Color(red: 94/255, green: 234/255, blue: 212/255)
    private let obsidian = Color(red: 19/255, green: 18/255, blue: 16/255)
    private let amber = Color(red: 251/255, green: 191/255, blue: 36/255)

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ShifaSplitActivityAttributes.self) { context in
            // Lock Screen / Notification Center Banner
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Label("ShifaClear · \(context.attributes.separationHours)h Safe Split", systemImage: "clock.arrow.2.circlepath")
                        .font(.caption.bold())
                        .foregroundStyle(teal)
                    Spacer()
                    Text(timerInterval: context.state.startedAt...context.state.targetDate, countsDown: true)
                        .font(.system(.headline, design: .rounded).bold())
                        .monospacedDigit()
                        .foregroundStyle(amber)
                }

                Text("\(context.attributes.firstDrug) taken → wait for \(context.attributes.secondDrug)")
                    .font(.subheadline.bold())
                    .foregroundStyle(.white)

                ProgressView(
                    timerInterval: context.state.startedAt...context.state.targetDate,
                    countsDown: false
                )
                .tint(teal)

                Text(context.state.statusNote)
                    .font(.caption2)
                    .foregroundStyle(Color.white.opacity(0.72))
            }
            .padding(14)
            .activityBackgroundTint(obsidian)
            .activitySystemActionForegroundColor(teal)
        } dynamicIsland: { context in
            DynamicIsland {
                // Expanded Dynamic Island
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.attributes.firstDrug, systemImage: "pills.fill")
                        .font(.caption2.bold())
                        .foregroundStyle(teal)
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(timerInterval: context.state.startedAt...context.state.targetDate, countsDown: true)
                        .font(.system(.callout, design: .rounded).bold())
                        .monospacedDigit()
                        .foregroundStyle(amber)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text("Safe window for \(context.attributes.secondDrug)")
                        .font(.caption.bold())
                        .foregroundStyle(.white)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 4) {
                        ProgressView(
                            timerInterval: context.state.startedAt...context.state.targetDate,
                            countsDown: false
                        )
                        .tint(teal)
                        Text("MD-validated 4h separation prevents thyroid malabsorption")
                            .font(.system(size: 10))
                            .foregroundStyle(Color.white.opacity(0.72))
                    }
                    .padding(.top, 2)
                }
            } compactLeading: {
                Image(systemName: "clock.arrow.2.circlepath")
                    .foregroundStyle(teal)
            } compactTrailing: {
                Text(timerInterval: context.state.startedAt...context.state.targetDate, countsDown: true)
                    .font(.system(size: 12, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundStyle(amber)
                    .frame(maxWidth: 52)
            } minimal: {
                Image(systemName: "pills.fill")
                    .foregroundStyle(teal)
            }
            .keylineTint(teal)
        }
    }
}
#endif
