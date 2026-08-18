export function AuthLoadingScreen() {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="flex flex-col items-center">
        {/* EBINUM mark */}
        <div className="flex items-center justify-center">
          <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center">
            <span className="text-lg font-bold text-white">E</span>
          </div>
        </div>

        {/* Brand */}
        <div className="mt-4">
          <span className="text-xl font-bold tracking-tight text-gray-900">
            EBINUM
          </span>
        </div>

        {/* Loading indicator */}
        <div className="mt-5 flex items-center gap-2">
          <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
          <div
            className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse"
            style={{ animationDelay: "150ms" }}
          />
          <div
            className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse"
            style={{ animationDelay: "300ms" }}
          />
        </div>

        <p className="mt-3 text-xs text-gray-500">Securing your session</p>
      </div>
    </div>
  );
}
