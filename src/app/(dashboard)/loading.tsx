export default function DashboardLoading() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-64 bg-slate-200/80 rounded-xl" />
          <div className="h-4 w-96 max-w-[75vw] bg-slate-200/60 rounded-lg" />
        </div>
        <div className="h-10 w-40 bg-slate-200/70 rounded-xl hidden sm:block" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="lms-card p-5 h-28 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-slate-200/80 shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-3 w-24 bg-slate-200/70 rounded" />
              <div className="h-6 w-16 bg-slate-200/90 rounded" />
              <div className="h-2.5 w-28 bg-slate-100 rounded" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="lms-card p-5 xl:col-span-8 h-72 bg-white" />
        <div className="lms-card p-5 xl:col-span-4 h-72 bg-white" />
      </div>
    </div>
  );
}
