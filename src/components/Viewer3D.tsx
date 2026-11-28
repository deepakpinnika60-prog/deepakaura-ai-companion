import { Canvas } from "@react-three/fiber";
import { OrbitControls, Environment, Lightformer } from "@react-three/drei";
import { useMemo } from "react";

export type Shape3D = {
  shape: "cube" | "sphere" | "torus" | "cone" | "cylinder" | "knot" | "molecule" | "solar";
  color?: string;
  atoms?: { el: string; x: number; y: number; z: number }[];
  bonds?: [number, number][];
};

const EL: Record<string, { c: string; r: number }> = {
  H: { c: "#f5f5f5", r: 0.28 }, C: { c: "#333333", r: 0.42 }, O: { c: "#e53935", r: 0.4 },
  N: { c: "#3949ab", r: 0.4 }, S: { c: "#fdd835", r: 0.48 }, Cl: { c: "#43a047", r: 0.46 }, Na: { c: "#8e24aa", r: 0.5 },
};

function Molecule({ atoms, bonds }: { atoms: NonNullable<Shape3D["atoms"]>; bonds: [number, number][] }) {
  const sticks = useMemo(
    () =>
      bonds.map(([a, b]) => {
        const A = atoms[a], B = atoms[b];
        if (!A || !B) return null;
        const mid = [(A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2] as const;
        const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        // rotate cylinder (Y-axis) to point along bond
        const axis = [dz, 0, -dx];
        const angle = Math.acos(dy / len);
        const n = Math.hypot(axis[0], axis[2]) || 1;
        const s = Math.sin(angle / 2);
        const q: [number, number, number, number] = [(axis[0] / n) * s, 0, (axis[2] / n) * s, Math.cos(angle / 2)];
        return { mid, len, q };
      }),
    [atoms, bonds],
  );
  return (
    <group>
      {atoms.map((a, i) => {
        const e = EL[a.el] ?? { c: "#90a4ae", r: 0.4 };
        return (
          <mesh key={i} position={[a.x, a.y, a.z]}>
            <sphereGeometry args={[e.r, 32, 32]} />
            <meshStandardMaterial color={e.c} roughness={0.35} />
          </mesh>
        );
      })}
      {sticks.map((s, i) =>
        s ? (
          <mesh key={`b${i}`} position={s.mid as unknown as [number, number, number]} quaternion={s.q}>
            <cylinderGeometry args={[0.08, 0.08, s.len, 12]} />
            <meshStandardMaterial color="#b0bec5" />
          </mesh>
        ) : null,
      )}
    </group>
  );
}

function Solar() {
  const planets = [
    { r: 2, s: 0.18, c: "#b0a090" }, { r: 3, s: 0.3, c: "#e0b070" }, { r: 4, s: 0.32, c: "#4a90e2" },
    { r: 5, s: 0.24, c: "#d0603a" }, { r: 6.6, s: 0.7, c: "#d8b080" },
  ];
  return (
    <group>
      <mesh>
        <sphereGeometry args={[1.1, 48, 48]} />
        <meshStandardMaterial color="#ffb300" emissive="#ff8f00" emissiveIntensity={1.2} />
      </mesh>
      {planets.map((p, i) => (
        <group key={i} rotation={[0, i * 1.3, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[p.r, 0.01, 8, 96]} />
            <meshBasicMaterial color="#888" />
          </mesh>
          <mesh position={[p.r, 0, 0]}>
            <sphereGeometry args={[p.s, 32, 32]} />
            <meshStandardMaterial color={p.c} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Primitive({ shape, color }: { shape: Shape3D["shape"]; color: string }) {
  return (
    <mesh>
      {shape === "cube" && <boxGeometry args={[2, 2, 2]} />}
      {shape === "sphere" && <sphereGeometry args={[1.4, 64, 64]} />}
      {shape === "torus" && <torusGeometry args={[1.2, 0.45, 32, 96]} />}
      {shape === "cone" && <coneGeometry args={[1.2, 2.4, 64]} />}
      {shape === "cylinder" && <cylinderGeometry args={[1, 1, 2.4, 64]} />}
      {shape === "knot" && <torusKnotGeometry args={[1, 0.35, 160, 24]} />}
      <meshStandardMaterial color={color} roughness={0.3} metalness={0.2} />
    </mesh>
  );
}

export default function Viewer3D({ spec }: { spec: Shape3D }) {
  const far = spec.shape === "solar" ? 12 : 5;
  return (
    <Canvas camera={{ position: [far * 0.6, far * 0.5, far], fov: 50 }} dpr={[1, 2]}>
      <color attach="background" args={["#0f1222"]} />
      <ambientLight intensity={0.4} />
      <directionalLight position={[4, 6, 5]} intensity={1.4} />
      <Environment resolution={64}>
        <Lightformer intensity={2} position={[0, 5, 0]} scale={[10, 10, 1]} />
        <Lightformer intensity={1} color="#8bb" position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 1, 1]} />
      </Environment>
      {spec.shape === "molecule" && spec.atoms?.length ? (
        <Molecule atoms={spec.atoms} bonds={spec.bonds ?? []} />
      ) : spec.shape === "solar" ? (
        <Solar />
      ) : (
        <Primitive shape={spec.shape} color={spec.color || "#6366f1"} />
      )}
      <OrbitControls autoRotate autoRotateSpeed={1.5} enablePan={false} />
    </Canvas>
  );
}
