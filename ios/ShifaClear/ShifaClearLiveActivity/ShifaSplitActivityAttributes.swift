#if canImport(ActivityKit)
import ActivityKit
import Foundation

/// Shared ActivityKit model for ShifaClear's 4-Hour Medication Safe Separation Live Activity
/// (e.g. Euthyrox 07:00 AM -> Caltrate D3 11:00 AM) shown on iPhone 17 Pro Max Dynamic Island
/// and Lock Screen. Add this file to BOTH the `ShifaClear` iOS app target AND the Widget Extension target.
public struct ShifaSplitActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var startedAt: Date
        public var targetDate: Date
        public var statusNote: String

        public init(startedAt: Date, targetDate: Date, statusNote: String) {
            self.startedAt = startedAt
            self.targetDate = targetDate
            self.statusNote = statusNote
        }
    }

    public var firstDrug: String
    public var secondDrug: String
    public var separationHours: Int

    public init(firstDrug: String, secondDrug: String, separationHours: Int = 4) {
        self.firstDrug = firstDrug
        self.secondDrug = secondDrug
        self.separationHours = separationHours
    }
}
#endif
