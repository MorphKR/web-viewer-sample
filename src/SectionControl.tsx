import React, { useEffect, useMemo, useState } from "react";

export type SectionAxis = "X" | "Y" | "Z";

export interface SectionState {
  enabled: boolean;
  axis: SectionAxis;
  flip: boolean;
  offset: number;
  stage_ready?: boolean;
}

interface Props {
  width: number;
  value: SectionState | null;
  onRefresh: () => void;
  onApplyAll: (next: SectionState) => void;
}

/**
 * SectionControl
 * - Right sidebar overlay UI
 * - Sends section_get_request / section_set_all_request via parent handlers
 */
export default function SectionControl({ width, value, onRefresh, onApplyAll }: Props) {
  const initial = useMemo<SectionState>(() => {
    return value ?? { enabled: false, axis: "X", flip: false, offset: 0 };
  }, [value]);

  const [enabled, setEnabled] = useState<boolean>(initial.enabled);
  const [axis, setAxis] = useState<SectionAxis>(initial.axis);
  const [flip, setFlip] = useState<boolean>(initial.flip);
  const [offset, setOffset] = useState<number>(initial.offset);

  useEffect(() => {
    if (!value) return;
    setEnabled(!!value.enabled);
    setAxis(((value.axis as SectionAxis) || "X").toUpperCase() as SectionAxis);
    setFlip(!!value.flip);
    setOffset(Number(value.offset ?? 0));
  }, [value]);

  const apply = () => {
    onApplyAll({
      enabled: !!enabled,
      axis: axis || "X",
      flip: !!flip,
      offset: Number(offset ?? 0),
      stage_ready: value?.stage_ready,
    });
  };

  return (
    <div
      style={{
        position: "absolute",
        right: 0,
        top: 0,
        width,
        padding: 10,
        boxSizing: "border-box",
        color: "#ddd",
        background: "rgba(20,20,20,0.85)",
        borderLeft: "1px solid rgba(255,255,255,0.1)",
        zIndex: 5,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontWeight: 700 }}>Section Control</div>
        <button onClick={onRefresh} style={{ height: 26 }}>
          Refresh
        </button>
      </div>

      <div style={{ marginTop: 8, fontSize: 12, opacity: 0.8 }}>
        stage_ready: {String(value?.stage_ready ?? "-")}
      </div>

      <hr style={{ opacity: 0.2, margin: "10px 0" }} />

      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <label style={{ width: 70 }}>Enabled</label>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
        <label style={{ width: 70 }}>Axis</label>
        {(["X", "Y", "Z"] as SectionAxis[]).map((a) => (
          <button
            key={a}
            onClick={() => setAxis(a)}
            style={{
              height: 28,
              minWidth: 38,
              fontWeight: 700,
              opacity: axis === a ? 1 : 0.6,
            }}
          >
            {a}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
        <label style={{ width: 70 }}>Flip</label>
        <input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} />
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <label style={{ width: 70 }}>Offset</label>
          <input
            type="number"
            value={Number.isFinite(offset) ? offset : 0}
            step={0.1}
            onChange={(e) => setOffset(parseFloat(e.target.value))}
            style={{ width: 120 }}
          />
        </div>
        <input
          type="range"
          min={-1000}
          max={1000}
          step={0.1}
          value={Number.isFinite(offset) ? offset : 0}
          onChange={(e) => setOffset(parseFloat(e.target.value))}
          style={{ width: "100%", marginTop: 6 }}
        />
      </div>

      <button onClick={apply} style={{ marginTop: 12, width: "100%", height: 32, fontWeight: 700 }}>
        Apply
      </button>

      <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75 }}>
        * UI 조작 후 Apply를 누르면 Kit로 section_set_all_request를 보냅니다.
      </div>
    </div>
  );
}