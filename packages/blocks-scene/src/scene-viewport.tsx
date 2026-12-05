'use client';

import { mountSceneViewer, type PreviewScene, type SceneViewer } from '@wavegrid/scene-viewer';
import type { UINodeProps } from 'blocks-schema';
import { useEffect, useRef, useState } from 'react';

import type { SceneRegistryOptions } from './registry';

export function SceneViewport({ props, resolveScene }: SceneRegistryOptions & { props: UINodeProps }) {
  const { sceneId, height = 480, ariaLabel = '3D scene' } = props;
  if (typeof sceneId !== 'string' || !sceneId.trim()) {
    return <p role="alert">SceneViewport requires a non-empty sceneId.</p>;
  }
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) {
    return <p role="alert">SceneViewport height must be a positive number.</p>;
  }
  if (typeof ariaLabel !== 'string' || !ariaLabel.trim()) {
    return <p role="alert">SceneViewport ariaLabel must be a non-empty string.</p>;
  }
  const scene = resolveScene(sceneId);
  if (!scene) return <p role="alert">Unknown scene: {sceneId}</p>;
  return <SceneCanvas scene={scene} height={height} ariaLabel={ariaLabel} />;
}

function SceneCanvas({ scene, height, ariaLabel }: { scene: PreviewScene; height: number; ariaLabel: string }) {
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<SceneViewer | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    viewer.current?.dispose();
    viewer.current = null;
  }, []);

  useEffect(() => {
    if (!container.current) return;
    try {
      if (viewer.current) {
        viewer.current.update(scene);
      } else {
        viewer.current = mountSceneViewer(container.current, scene);
        viewer.current.setSplitView(false);
      }
      setError(null);
    } catch (cause) {
      setError(`Could not render scene: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }, [scene]);

  return (
    <>
      <div ref={container} role="region" aria-label={ariaLabel} style={{ height, position: 'relative', overflow: 'hidden' }} />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
