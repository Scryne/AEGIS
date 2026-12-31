"use client";

import { LoadError, type LoadErrorProps } from "@/components/load-error";

export default function SectionError(props: LoadErrorProps) {
  return (
    <div className="page">
      <LoadError {...props} />
    </div>
  );
}
