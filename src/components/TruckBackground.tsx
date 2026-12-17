import Image from "next/image";

export function TruckBackground({ overlayClassName }: { overlayClassName: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      <Image
        src="/truck-background.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center"
      />
      <div className={`absolute inset-0 ${overlayClassName}`} />
    </div>
  );
}
