export function Logo({
  className = "h-8 w-auto",
}: {
  className?: string;
}) {
  return (
    <span className="inline-flex items-center justify-center rounded-md bg-white px-2 py-1 shadow-xs">
      <img
        src="/logo.jpg"
        alt="Logo TruckSlot SAV"
        className={className}
      />
    </span>
  );
}
