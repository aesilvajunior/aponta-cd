import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { IconRotateCcw, IconUpload } from "./Icons";

function buildParametricMesh(spec) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: spec.color ?? 0x8b4513,
    roughness: spec.roughness ?? 0.35,
    metalness: spec.metalness ?? 0.1,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: spec.color ?? 0x8b4513,
    roughness: Math.max(0.15, (spec.roughness ?? 0.35) - 0.08),
    metalness: (spec.metalness ?? 0.1) + 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x1b5299,
    roughness: 0.3,
    metalness: 0.15,
  });

  if (spec.shape === "elbow") {
    const bend = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.36, 24, 36, Math.PI / 2), mat);
    bend.position.set(-0.5, -0.5, 0);
    group.add(bend);

    const collarA = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.42, 28), collarMat);
    collarA.position.set(0.5, -0.5, 0);
    group.add(collarA);

    const collarB = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.42, 28), collarMat);
    collarB.rotation.z = Math.PI / 2;
    collarB.position.set(-0.5, 0.5, 0);
    group.add(collarB);
  } else if (spec.shape === "tee") {
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 2.3, 28), mat);
    main.rotation.z = Math.PI / 2;
    group.add(main);

    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.25, 28), mat);
    branch.position.set(0, 0.62, 0);
    group.add(branch);

    const ringL = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 28), collarMat);
    ringL.rotation.z = Math.PI / 2;
    ringL.position.set(-1.05, 0, 0);
    group.add(ringL);

    const ringR = ringL.clone();
    ringR.position.set(1.05, 0, 0);
    group.add(ringR);

    const ringTop = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.28, 28), collarMat);
    ringTop.position.set(0, 1.15, 0);
    group.add(ringTop);
  } else if (spec.shape === "pipe") {
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 3.0, 32, 1, false), mat);
    outer.rotation.z = Math.PI / 2.2;
    group.add(outer);

    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.5, 32), collarMat);
    bell.rotation.z = Math.PI / 2.2;
    bell.position.set(-1.35, -0.2, 0);
    group.add(bell);
  } else if (spec.shape === "coupling") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.8, 32), mat);
    body.rotation.z = Math.PI / 2;
    group.add(body);

    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.06, 14, 32), collarMat);
    rib.rotation.y = Math.PI / 2;
    group.add(rib);
  } else if (spec.shape === "valve") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.0, 28), mat);
    body.rotation.z = Math.PI / 2;
    group.add(body);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.52, 24, 24), collarMat);
    group.add(core);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.72, 20), collarMat);
    stem.position.set(0, 0.56, 0);
    group.add(stem);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.24), accentMat);
    handle.position.set(0, 0.96, 0);
    group.add(handle);
  } else if (spec.shape === "basin") {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 1.85), mat);
    base.position.set(0, -0.1, 0);
    group.add(base);

    const innerRim = new THREE.Mesh(
      new THREE.BoxGeometry(1.72, 0.12, 1.48),
      new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.2, metalness: 0.08 })
    );
    innerRim.position.set(0, 0.23, 0);
    group.add(innerRim);

    const drain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.18, metalness: 0.85 })
    );
    drain.position.set(0, 0.29, 0.12);
    group.add(drain);
  } else if (spec.shape === "tank") {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.92, 1.45, 36), mat);
    group.add(cyl);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.06, 0.16, 36), collarMat);
    lid.position.set(0, 0.78, 0);
    group.add(lid);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.25, 1.45), mat);
    group.add(box);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(1.77, 0.12, 0.34), accentMat);
    tape.position.set(0, 0.58, 0);
    group.add(tape);
  }

  return group;
}

export default function Product3DViewer({ spec, sku = "" }) {
  const mountRef = useRef(null);
  const fileInputRef = useRef(null);
  const rootGroupRef = useRef(null);
  const rotRef = useRef({ x: 0.32, y: 0.65, zoom: 4.1, autoRotate: true });
  const [glbName, setGlbName] = useState("");
  const [glbError, setGlbError] = useState("");

  useEffect(() => {
    setGlbName("");
    setGlbError("");
  }, [sku]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 290;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 0.6, rotRef.current.zoom);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Iluminação de estúdio limpa
    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 1.15);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(4, 6, 5);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rim.position.set(-4, 2, -4);
    scene.add(rim);

    const grid = new THREE.GridHelper(6, 12, 0x64748b, 0x94a3b8);
    grid.position.y = -1.25;
    grid.material.opacity = 0.22;
    grid.material.transparent = true;
    scene.add(grid);

    const rootGroup = new THREE.Group();
    const mesh = buildParametricMesh(spec);
    rootGroup.add(mesh);
    scene.add(rootGroup);
    rootGroupRef.current = rootGroup;

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    function onPointerDown(e) {
      dragging = true;
      rotRef.current.autoRotate = false;
      lastX = e.clientX;
      lastY = e.clientY;
    }

    function onPointerMove(e) {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      rotRef.current.y += dx * 0.01;
      rotRef.current.x = Math.max(-1.2, Math.min(1.2, rotRef.current.x + dy * 0.01));
    }

    function onPointerUp() {
      dragging = false;
    }

    function onWheel(e) {
      e.preventDefault();
      rotRef.current.zoom = Math.max(2.3, Math.min(7.5, rotRef.current.zoom + e.deltaY * 0.0025));
    }

    const dom = renderer.domElement;
    dom.style.cursor = "grab";
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    function onResize() {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 290;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", onResize);

    let rafId = 0;
    function animate() {
      if (rotRef.current.autoRotate) {
        rotRef.current.y += 0.006;
      }
      rootGroup.rotation.x += (rotRef.current.x - rootGroup.rotation.x) * 0.14;
      rootGroup.rotation.y += (rotRef.current.y - rootGroup.rotation.y) * 0.14;
      camera.position.z += (rotRef.current.zoom - camera.position.z) * 0.14;
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    }
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
    };
  }, [spec]);

  function handleLoadGlb(e) {
    const file = e.target.files?.[0];
    if (!file || !rootGroupRef.current) return;
    setGlbError("");
    const url = URL.createObjectURL(file);
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        URL.revokeObjectURL(url);
        const group = rootGroupRef.current;
        if (!group) return;
        group.clear();

        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 2.2 / maxDim;
        model.scale.setScalar(scale);
        model.position.sub(center.multiplyScalar(scale));
        group.add(model);
        setGlbName(file.name);
      },
      undefined,
      () => {
        URL.revokeObjectURL(url);
        setGlbError("Não foi possível carregar este arquivo .glb.");
      }
    );
    e.target.value = "";
  }

  function handleResetView() {
    rotRef.current = { x: 0.32, y: 0.65, zoom: 4.1, autoRotate: true };
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div
        ref={mountRef}
        aria-label={`Visualização 3D de ${spec.shapeLabel}`}
        style={{
          width: "100%",
          height: 300,
          borderRadius: 14,
          border: "1px solid var(--ui-border)",
          background: "var(--ui-surface-subtle)",
          overflow: "hidden",
          touchAction: "none",
        }}
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12, color: "var(--ui-ink-muted)" }}>
          {glbName ? `Modelo 3D: ${glbName}` : `${spec.shapeLabel} · ${spec.materialLabel} (arraste p/ girar 360°)`}
        </span>

        <div style={{ display: "flex", gap: 6 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            onChange={handleLoadGlb}
            style={{ display: "none" }}
          />
          <button type="button" className="btn-small" onClick={handleResetView}>
            <IconRotateCcw size={13} /> Centralizar
          </button>
          <button type="button" className="btn-small" onClick={() => fileInputRef.current?.click()}>
            <IconUpload size={13} /> Carregar .glb
          </button>
        </div>
      </div>

      {glbError && (
        <div className="kiosk-distance-feedback is-error" role="alert">
          {glbError}
        </div>
      )}
    </div>
  );
}
