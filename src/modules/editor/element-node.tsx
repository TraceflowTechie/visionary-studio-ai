"use client";
import { memo } from "react";
import { Arrow, Ellipse, Group, Line, Rect, Shape, Text } from "react-konva";
import type Konva from "konva";
import type { DesignElement } from "@/modules/document";
import { describeElement, groupConfig, type NodeDescription } from "@/modules/rendering";
import { useAssetImage } from "./use-asset-image";

/** Text can be typed into, and images can be cropped. */
export const isEditable = (el: DesignElement) => (el.type === "text" || el.type === "image") && !el.locked;

function DescribedNode({ node: { kind, config }, visible }: { node: NodeDescription; visible: boolean }) {
  switch (kind) {
    case "Rect":
      return <Rect {...config} />;
    case "Ellipse":
      return <Ellipse {...(config as unknown as Konva.EllipseConfig)} />;
    case "Line":
      return <Line {...config} />;
    case "Arrow":
      return <Arrow {...(config as unknown as Konva.ArrowConfig)} />;
    case "Shape":
      return <Shape {...config} visible={visible} />;
    case "Text":
      return <Text {...config} visible={visible} />;
  }
}

export const ElementNode = memo(function ElementNode({
  element,
  editing,
  fontEpoch,
  onPointerDown,
  onEdit,
}: {
  element: DesignElement;
  editing: boolean;
  /** Changes when a font finishes loading, to redraw text that was drawn with a fallback. */
  fontEpoch: number;
  onPointerDown: (id: string, event: Konva.KonvaEventObject<PointerEvent>) => void;
  onEdit: (id: string) => void;
}) {
  const image = useAssetImage(element.type === "image" ? element.assetId : null);
  return (
    <Group
      id={element.id}
      {...groupConfig(element)}
      onPointerDown={(event) => onPointerDown(element.id, event)}
      onPointerDblClick={() => isEditable(element) && onEdit(element.id)}
    >
      {/* Gives the resize handles the element's exact box, whatever its drawing covers. */}
      <Rect width={element.width} height={element.height} listening={false} />
      <DescribedNode key={fontEpoch} node={describeElement(element, image)} visible={!editing} />
    </Group>
  );
});
