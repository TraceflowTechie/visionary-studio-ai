"use client";
import { memo, useEffect, useState } from "react";
import { Arrow, Ellipse, Group, Image, Line, Rect, Text } from "react-konva";
import type Konva from "konva";
import { loadAssetImage } from "@/modules/assets";
import type { DesignElement } from "@/modules/document";
import { describeElement, groupConfig, type NodeDescription } from "@/modules/rendering";

function useAssetImage(assetId: string | null) {
  const [loaded, setLoaded] = useState<{ assetId: string; image: ImageBitmap | null } | null>(null);
  useEffect(() => {
    if (!assetId) return;
    let current = true;
    loadAssetImage(assetId).then(
      (image) => current && setLoaded({ assetId, image }),
      () => current && setLoaded({ assetId, image: null }),
    );
    return () => {
      current = false;
    };
  }, [assetId]);
  return loaded?.assetId === assetId ? loaded.image : null;
}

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
    case "Image":
      return <Image alt="" {...(config as unknown as Konva.ImageConfig)} />;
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
      onPointerDblClick={() => element.type === "text" && !element.locked && onEdit(element.id)}
    >
      {/* Gives the resize handles the element's exact box, whatever its drawing covers. */}
      <Rect width={element.width} height={element.height} listening={false} />
      <DescribedNode key={fontEpoch} node={describeElement(element, image)} visible={!editing} />
    </Group>
  );
});
