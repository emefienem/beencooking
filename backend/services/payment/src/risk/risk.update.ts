// // backend/services/payment/src/risk/risk.update.ts
// import { RiskScoringService } from "./risk.service";

// const pendingRiskUpdates = new Set<string>();

// export function scheduleRiskUpdate(customerId: string, businessEmail: string) {
//   pendingRiskUpdates.add(customerId);

//   // debounce flush every 1-2 seconds
//   if (!scheduleRiskUpdate.timer) {
//     scheduleRiskUpdate.timer = setTimeout(async () => {
//       const toUpdate = Array.from(pendingRiskUpdates);
//       pendingRiskUpdates.clear();
//       scheduleRiskUpdate.timer = null;

//       await Promise.all(
//         toUpdate.map((id) =>
//           RiskScoringService.updateCustomerRiskScore(id, businessEmail)
//         )
//       );
//     }, 2000);
//   }
// }

// // attach a property to the function to track the timer
// scheduleRiskUpdate.timer = null as NodeJS.Timeout | null;
