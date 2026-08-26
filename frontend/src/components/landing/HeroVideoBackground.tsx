import { useState } from "react";
import { motion } from "motion/react";

interface HeroVideoBackgroundProps {
  sources?: { src: string; type?: string }[];
  poster?: string;
}

// export function HeroVideoBackground({
//   sources,
//   poster,
// }: HeroVideoBackgroundProps) {
//   const [videoFailed, setVideoFailed] = useState(
//     !sources || sources.length === 0,
//   );

//   return (
//     <div className="absolute inset-0">
//       {!videoFailed && (
//         <video
//           className="absolute inset-0 h-full w-full object-cover"
//           autoPlay
//           muted
//           loop
//           playsInline
//           preload="metadata"
//           poster={poster}
//           onError={() => setVideoFailed(true)}
//         >
//           {sources!.map((s) => (
//             <source key={s.src} src={s.src} type={s.type ?? "video/mp4"} />
//           ))}
//         </video>
//       )}

//       {/* Fallback: shown until a real video is wired up, or if the video
//           fails to load. Prevents the hero from ever looking broken/blank. */}
//       {videoFailed && (
//         <div className="absolute inset-0 bg-primary overflow-hidden">
//           <motion.div
//             className="absolute top-1/4 left-1/4 h-150 w-150 rounded-full opacity-30 blur-[120px]"
//             style={{
//               background:
//                 "radial-gradient(circle, #2563eb 0%, transparent 70%)",
//             }}
//             animate={{ x: [0, 80, -40, 0], y: [0, 60, -40, 0] }}
//             transition={{ duration: 20, repeat: Infinity, ease: "easeInOut" }}
//           />
//           <motion.div
//             className="absolute bottom-1/4 right-1/4 h-125 w-125 rounded-full opacity-25 blur-[120px]"
//             style={{
//               background:
//                 "radial-gradient(circle, #9333ea 0%, transparent 70%)",
//             }}
//             animate={{ x: [0, -60, 40, 0], y: [0, -50, 30, 0] }}
//             transition={{ duration: 24, repeat: Infinity, ease: "easeInOut" }}
//           />
//           <div
//             className="absolute inset-0 opacity-20"
//             style={{
//               backgroundImage:
//                 "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
//               backgroundSize: "56px 56px",
//             }}
//           />
//         </div>
//       )}

//       {/* legibility overlay — sits above either the video or the fallback */}
//       <div className="absolute inset-0 bg-linear-to-b from-black/55 via-black/45 to-[#070B14]" />
//       <div className="absolute inset-0 bg-linear-to-r from-blue-950/30 via-transparent to-purple-950/30" />
//     </div>
//   );
// }

export function HeroVideoBackground({
  sources,
  poster,
}: HeroVideoBackgroundProps) {
  const [videoFailed, setVideoFailed] = useState(
    !sources || sources.length === 0,
  );

  return (
    <div className="absolute inset-0">
      {!videoFailed && (
        <video
          className="absolute inset-0 h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={poster}
          onError={() => setVideoFailed(true)}
        >
          {sources!.map((s) => (
            <source key={s.src} src={s.src} type={s.type ?? "video/mp4"} />
          ))}
        </video>
      )}

      {videoFailed && (
        <div className="absolute inset-0 bg-primary overflow-hidden">
          <motion.div
            className="absolute top-1/4 left-1/4 h-150 w-150 rounded-full opacity-30 blur-[120px]"
            style={{
              background:
                "radial-gradient(circle, #2563eb 0%, transparent 70%)",
            }}
            animate={{ x: [0, 80, -40, 0], y: [0, 60, -40, 0] }}
            transition={{
              duration: 20,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />

          <motion.div
            className="absolute bottom-1/4 right-1/4 h-125 w-125 rounded-full opacity-25 blur-[120px]"
            style={{
              background:
                "radial-gradient(circle, #9333ea 0%, transparent 70%)",
            }}
            animate={{ x: [0, -60, 40, 0], y: [0, -50, 30, 0] }}
            transition={{
              duration: 24,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />

          <div
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)",
              backgroundSize: "56px 56px",
            }}
          />
        </div>
      )}
    </div>
  );
}
