export function DashboardShellSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-gray-200 bg-white md:block">
          {/* Logo */}
          <div className="flex h-16 items-center border-b border-gray-200 px-5">
            <div className="h-7 w-28 rounded-md bg-gray-200 animate-pulse" />
          </div>

          {/* Navigation */}
          <div className="space-y-2 p-3">
            {Array.from({ length: 9 }).map((_, index) => (
              <div
                key={index}
                className="flex h-10 items-center gap-3 rounded-lg px-3"
              >
                <div className="h-4 w-4 rounded bg-gray-200 animate-pulse" />
                <div
                  className={`h-3 rounded bg-gray-100 animate-pulse ${
                    index % 3 === 0 ? "w-24" : index % 3 === 1 ? "w-20" : "w-28"
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Bottom section */}
          <div className="absolute bottom-0 w-64 border-t border-gray-200 p-3">
            <div className="flex h-10 items-center gap-3 rounded-lg px-3">
              <div className="h-4 w-4 rounded bg-gray-200 animate-pulse" />
              <div className="h-3 w-20 rounded bg-gray-100 animate-pulse" />
            </div>
          </div>
        </aside>

        {/* Main application */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header */}
          <header className="flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white px-6">
            <div className="h-6 w-32 rounded-md bg-gray-200 animate-pulse" />

            <div className="flex items-center gap-4">
              <div className="hidden h-4 w-28 rounded bg-gray-100 animate-pulse sm:block" />

              <div className="h-9 w-9 rounded-full bg-gray-200 animate-pulse" />
            </div>
          </header>

          {/* Page content */}
          <main className="flex-1 overflow-auto p-6">
            <div className="mx-auto max-w-7xl space-y-6">
              {/* Page heading */}
              <div className="space-y-2">
                <div className="h-8 w-48 rounded-md bg-gray-200 animate-pulse" />
                <div className="h-4 w-72 rounded bg-gray-100 animate-pulse" />
              </div>

              {/* Summary cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-gray-200 bg-white p-5"
                  >
                    <div className="h-4 w-24 rounded bg-gray-100 animate-pulse" />

                    <div className="mt-4 h-8 w-32 rounded-md bg-gray-200 animate-pulse" />

                    <div className="mt-3 h-3 w-20 rounded bg-gray-100 animate-pulse" />
                  </div>
                ))}
              </div>

              {/* Main content */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                {/* Large panel */}
                <div className="rounded-xl border border-gray-200 bg-white p-5 xl:col-span-2">
                  <div className="flex items-center justify-between">
                    <div className="h-5 w-36 rounded bg-gray-200 animate-pulse" />

                    <div className="h-8 w-20 rounded-lg bg-gray-100 animate-pulse" />
                  </div>

                  <div className="mt-6 h-64 rounded-lg bg-gray-50 animate-pulse" />
                </div>

                {/* Side panel */}
                <div className="rounded-xl border border-gray-200 bg-white p-5">
                  <div className="h-5 w-32 rounded bg-gray-200 animate-pulse" />

                  <div className="mt-6 space-y-5">
                    {Array.from({ length: 5 }).map((_, index) => (
                      <div key={index} className="flex items-center gap-3">
                        <div className="h-9 w-9 shrink-0 rounded-full bg-gray-100 animate-pulse" />

                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="h-3 w-3/4 rounded bg-gray-200 animate-pulse" />
                          <div className="h-3 w-1/2 rounded bg-gray-100 animate-pulse" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
