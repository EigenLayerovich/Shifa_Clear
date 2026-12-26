#if canImport(HealthKit)
import Foundation
import HealthKit
import Observation

/// Native Apple HealthKit Reader for ShifaClear iOS (iPhone 17 Pro Max + Apple Watch Ultra 2).
/// Reads latest Resting Heart Rate, Blood Pressure (Systolic/Diastolic), SpO2, and Blood Glucose
/// strictly on-device so ShifaClear can cross-check live wearable vitals against active prescriptions.
@MainActor
@Observable
final class HealthKitVitalsManager {
    static let shared = HealthKitVitalsManager()

    var heartRateBpm: Double?
    var systolicBp: Double?
    var diastolicBp: Double?
    var spo2Percent: Double?
    var isAuthorized = false
    var statusMessage: String = "Tap to sync Apple Watch / HealthKit vitals"

    private let healthStore = HKHealthStore()

    var isAvailable: Bool {
        HKHealthStore.isHealthDataAvailable()
    }

    func requestAccessAndFetchLatest() async {
        guard isAvailable else {
            statusMessage = "HealthKit unavailable on this device."
            return
        }

        let typesToRead: Set<HKObjectType> = Set([
            HKObjectType.quantityType(forIdentifier: .heartRate),
            HKObjectType.quantityType(forIdentifier: .bloodPressureSystolic),
            HKObjectType.quantityType(forIdentifier: .bloodPressureDiastolic),
            HKObjectType.quantityType(forIdentifier: .oxygenSaturation),
        ].compactMap { $0 })

        do {
            try await healthStore.requestAuthorization(toShare: [], read: typesToRead)
            isAuthorized = true
            statusMessage = "Reading latest Apple Watch / HealthKit vitals..."

            heartRateBpm = await fetchLatestQuantity(.heartRate, unit: HKUnit.count().unitDivided(by: .minute()))
            systolicBp = await fetchLatestQuantity(.bloodPressureSystolic, unit: .millimeterOfMercury())
            diastolicBp = await fetchLatestQuantity(.bloodPressureDiastolic, unit: .millimeterOfMercury())
            if let spo2Raw = await fetchLatestQuantity(.oxygenSaturation, unit: .percent()) {
                spo2Percent = (spo2Raw * 100).rounded()
            }

            statusMessage = "HealthKit vitals synced from iPhone & Apple Watch."
        } catch {
            statusMessage = "HealthKit permission not granted."
        }
    }

    private func fetchLatestQuantity(_ identifier: HKQuantityTypeIdentifier, unit: HKUnit) async -> Double? {
        guard let qtyType = HKQuantityType.quantityType(forIdentifier: identifier) else { return nil }
        return await withCheckedContinuation { continuation in
            let sort = NSSortDescriptor(key: HKSampleSortIdentifierEndDate, ascending: false)
            let query = HKSampleQuery(
                sampleType: qtyType,
                predicate: nil,
                limit: 1,
                sortDescriptors: [sort]
            ) { _, samples, _ in
                guard let sample = samples?.first as? HKQuantitySample else {
                    continuation.resume(returning: nil)
                    return
                }
                continuation.resume(returning: sample.quantity.doubleValue(for: unit))
            }
            healthStore.execute(query)
        }
    }
}
#endif
