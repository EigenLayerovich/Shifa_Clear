#if os(watchOS)
import SwiftUI
import WidgetKit

/// Apple Watch Ultra 2 Watch Face Complication & Smart Stack Widget for ShifaClear.
/// Displays the active 4-hour safe medication split countdown ring (Euthyrox -> Caltrate)
/// or urgent 998 Medical ID status right on the Modular Ultra watch face.
struct ShifaWatchEntry: TimelineEntry {
    let date: Date
    let firstDrug: String
    let secondDrug: String
    let splitStart: Date?
    let splitEnd: Date?
    let urgentHeadline: String?
}

struct ShifaWatchProvider: TimelineProvider {
    func placeholder(in context: Context) -> ShifaWatchEntry {
        ShifaWatchEntry(
            date: Date(),
            firstDrug: "Euthyrox",
            secondDrug: "Caltrate",
            splitStart: Date(),
            splitEnd: Date().addingTimeInterval(4 * 3600),
            urgentHeadline: nil
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (ShifaWatchEntry) -> Void) {
        completion(loadCurrentEntry())
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ShifaWatchEntry>) -> Void) {
        let entry = loadCurrentEntry()
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 10, to: Date()) ?? Date().addingTimeInterval(600)
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
    }

    private func loadCurrentEntry() -> ShifaWatchEntry {
        let defaults = UserDefaults.standard
        let targetTs = defaults.double(forKey: "shifaclear_split_target")
        let hasActiveTimer = targetTs > Date().timeIntervalSince1970
        let targetDate = hasActiveTimer ? Date(timeIntervalSince1970: targetTs) : nil
        let startDate = targetDate?.addingTimeInterval(-4 * 3600)

        return ShifaWatchEntry(
            date: Date(),
            firstDrug: "Euthyrox",
            secondDrug: "Caltrate",
            splitStart: startDate,
            splitEnd: targetDate,
            urgentHeadline: nil
        )
    }
}

struct ShifaWatchComplicationView: View {
    @Environment(\.widgetFamily) private var family
    let entry: ShifaWatchEntry

    private let teal = Color(red: 45/255, green: 212/255, blue: 191/255)
    private let amber = Color(red: 251/255, green: 191/255, blue: 36/255)

    var body: some View {
        switch family {
        case .accessoryCircular:
            if let start = entry.splitStart, let end = entry.splitEnd {
                Gauge(value: progress(start: start, end: end), in: 0...1) {
                    Image(systemName: "pills.fill")
                } currentValueLabel: {
                    Text(end, style: .timer)
                        .font(.system(size: 10, weight: .bold, design: .rounded))
                        .monospacedDigit()
                }
                .gaugeStyle(.accessoryCircular)
                .tint(teal)
            } else {
                ZStack {
                    AccessoryWidgetBackground()
                    VStack(spacing: 1) {
                        Image(systemName: "cross.case.fill")
                            .font(.caption.bold())
                            .foregroundStyle(teal)
                        Text("4h OK")
                            .font(.system(size: 9, weight: .bold))
                    }
                }
            }

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Image(systemName: "clock.arrow.2.circlepath")
                        .font(.caption2.bold())
                        .foregroundStyle(teal)
                    Text("ShifaClear 4h Split")
                        .font(.caption2.bold())
                        .foregroundStyle(teal)
                }
                if let end = entry.splitEnd {
                    Text("\(entry.secondDrug) in \(end, style: .timer)")
                        .font(.caption.bold())
                        .monospacedDigit()
                        .foregroundStyle(amber)
                    Text("After \(entry.firstDrug) · Tap for 998 ID")
                        .font(.system(size: 10))
                        .foregroundStyle(.secondary)
                } else {
                    Text("\(entry.firstDrug) → \(entry.secondDrug)")
                        .font(.caption.bold())
                    Text("Tap to start 4h countdown")
                        .font(.system(size: 10))
                        .foregroundStyle(.secondary)
                }
            }

        default:
            Image(systemName: "pills.fill")
                .widgetLabel {
                    if let end = entry.splitEnd {
                        Text(end, style: .timer)
                    } else {
                        Text("ShifaClear")
                    }
                }
        }
    }

    private func progress(start: Date, end: Date) -> Double {
        let total = max(1, end.timeIntervalSince(start))
        let elapsed = max(0, Date().timeIntervalSince(start))
        return min(1, elapsed / total)
    }
}

@main
struct ShifaWatchComplicationBundle: WidgetBundle {
    var body: some Widget {
        ShifaWatchComplication()
    }
}

struct ShifaWatchComplication: Widget {
    let kind = "ShifaWatchComplication"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: ShifaWatchProvider()) { entry in
            ShifaWatchComplicationView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("ShifaClear 4h Split & ID")
        .description("Live 4-hour thyroid/calcium countdown and 1-tap UAE 998 Medical ID.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryCorner])
    }
}
#endif
