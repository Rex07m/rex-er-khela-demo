import { useRef, type CSSProperties, type RefObject } from "react";
import VariableProximity, { type VariableProximityFalloff } from "./VariableProximity";

interface ProximityHeadingProps {
  as?: "h2" | "h3" | "span";
  id?: string;
  label: string;
  className?: string;
  style?: CSSProperties;
  radius?: number;
  falloff?: VariableProximityFalloff;
  fromWeight?: number;
  toWeight?: number;
  fromColor?: string;
  toColor?: string;
  scale?: number;
  lift?: number;
}

/**
 * Reusable interactive header wrapper powered by React Bits <VariableProximity />.
 * Scopes pointer distance checks tightly to the heading's own bounding box via containerRef.
 */
export function ProximityHeading({
  as = "h2",
  id,
  label,
  className = "section-heading",
  style,
  radius = 125,
  falloff = "gaussian",
  fromWeight = 520,
  toWeight = 1000,
  fromColor = "#faf2e1",
  toColor = "#2ce6ff",
  scale = 1.05,
  lift = 0.04,
}: ProximityHeadingProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const content = (
    <VariableProximity
      label={label}
      fromFontVariationSettings={`'wght' ${fromWeight}, 'opsz' 18`}
      toFontVariationSettings={`'wght' ${toWeight}, 'opsz' 48`}
      containerRef={containerRef}
      radius={radius}
      falloff={falloff}
      smoothing={0.2}
      fromColor={fromColor}
      toColor={toColor}
      scale={scale}
      lift={lift}
    />
  );

  if (as === "span") {
    return (
      <span
        id={id}
        ref={containerRef as RefObject<HTMLSpanElement | null>}
        className={className}
        style={{ position: "relative", ...style }}
      >
        {content}
      </span>
    );
  }

  if (as === "h3") {
    return (
      <h3
        id={id}
        ref={containerRef as RefObject<HTMLHeadingElement | null>}
        className={className}
        style={{ position: "relative", ...style }}
      >
        {content}
      </h3>
    );
  }

  return (
    <h2
      id={id}
      ref={containerRef as RefObject<HTMLHeadingElement | null>}
      className={className}
      style={{ position: "relative", ...style }}
    >
      {content}
    </h2>
  );
}
