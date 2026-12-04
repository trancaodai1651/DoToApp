import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { PreviewObject } from '../../api/printing';

interface MeshPreviewProps {
  objects: PreviewObject[];
  bed: { width: number; depth: number } | null;
}

const SUBTYPE_COLOR: Record<string, string> = {
  modifier_part: '#8e8e8e',
  negative_part: '#c62828',
  support_enforcer: '#1e88e5',
  support_blocker: '#e53935',
};

/** Xem trước hình học thật (toạ độ thế giới, Z hướng lên như máy in). */
export function MeshPreview({ objects, bed }: MeshPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const width = host.clientWidth || 640;
    const height = host.clientHeight || 460;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f4f1ea');
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 10000);
    camera.up.set(0, 0, 1);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    host.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(200, -300, 400);
    scene.add(dir);

    const box = new THREE.Box3();
    const disposables: { dispose: () => void }[] = [];
    for (const obj of objects) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(obj.positions, 3));
      geometry.setIndex(obj.indices);
      geometry.computeVertexNormals();
      const isPart = obj.subtype === 'normal_part';
      const material = new THREE.MeshStandardMaterial({
        color: isPart ? (obj.color ?? '#b0b0b0') : (SUBTYPE_COLOR[obj.subtype] ?? '#999999'),
        transparent: !isPart,
        opacity: isPart ? 1 : 0.35,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);
      box.expandByObject(mesh);
      disposables.push(geometry, material);
    }
    if (bed) {
      const plane = new THREE.PlaneGeometry(bed.width, bed.depth);
      const mat = new THREE.MeshBasicMaterial({ color: '#d9d2c3', side: THREE.DoubleSide });
      const m = new THREE.Mesh(plane, mat);
      m.position.set(bed.width / 2, bed.depth / 2, -0.01);
      scene.add(m);
      disposables.push(plane, mat);
      const grid = new THREE.GridHelper(Math.max(bed.width, bed.depth), 16, '#a89f8c', '#c9c1b0');
      grid.rotation.x = Math.PI / 2;
      grid.position.set(bed.width / 2, bed.depth / 2, 0);
      scene.add(grid);
      box.expandByPoint(new THREE.Vector3(0, 0, 0)).expandByPoint(new THREE.Vector3(bed.width, bed.depth, 0));
    }
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length() || 100;
    camera.position.set(center.x + size * 0.6, center.y - size * 0.9, center.z + size * 0.7);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.update();

    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();
    const onResize = () => {
      const w = host.clientWidth || width;
      const h = host.clientHeight || height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      host.removeChild(renderer.domElement);
    };
  }, [objects, bed]);

  return <div ref={hostRef} className="printing-preview" aria-label="Xem trước mô hình 3D" />;
}
