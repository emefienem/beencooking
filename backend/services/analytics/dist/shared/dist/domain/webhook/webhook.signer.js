"use strict";
// // backend/shared/src/domain/webhook/webhook.signer.ts
// import crypto from "crypto";
// export class WebhookSigner {
//   static sign(payload: string, secret: string, timestamp: number): string {
//     return crypto
//       .createHmac("sha256", secret)
//       .update(`${timestamp}.${payload}`)
//       .digest("hex");
//   }
//   // static verify(
//   //   payload: string,
//   //   timestamp: number,
//   //   signature: string,
//   //   secret: string
//   // ): boolean {
//   //   const expected = this.sign(payload, secret, timestamp);
//   //   try {
//   //     return crypto.timingSafeEqual(
//   //       Buffer.from(signature),
//   //       Buffer.from(expected)
//   //     );
//   //   } catch {
//   //     return false;
//   //   }
//   // }
//   static verify(
//     payload: string,
//     timestamp: number,
//     signature: string,
//     secret: string,
//     tolerance = 300 // 5 minutes
//   ): boolean {
//     try {
//       if (!payload || !signature || !secret || !timestamp) {
//         return false;
//       }
//       const now = Math.floor(Date.now() / 1000);
//       if (Math.abs(now - timestamp) > tolerance) {
//         return false; // replay attack
//       }
//       const expected = WebhookSigner.sign(payload, secret, timestamp);
//       return crypto.timingSafeEqual(
//         Buffer.from(signature),
//         Buffer.from(expected)
//       );
//     } catch {
//       return false;
//     }
//   }
// }
