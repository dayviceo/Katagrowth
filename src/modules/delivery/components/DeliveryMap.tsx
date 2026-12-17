"use client";

/**
 * Mapa de entrega (MapLibre GL + OpenFreeMap, sem chave).
 * Import dinâmico: o bundle do MapLibre só carrega onde o mapa
 * aparece. Se tile/estilo falhar, degrada para mensagem honesta —
 * mapa nunca quebra checkout nem Manager. Atribuição visível.
 * Estilo configurável por NEXT_PUBLIC_MAP_STYLE_URL (padrão
 * OpenFreeMap liberty); trocar de provedor não exige código.
 */
import { useEffect, useRef, useState } from "react";
import type { GeoPoint } from "@/modules/delivery/zones";

export interface MapCircle {
  center: GeoPoint;
  radiusKm: number;
  label: string;
}

const DEFAULT_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export function mapStyleUrl(): string {
  const configured = process.env.NEXT_PUBLIC_MAP_STYLE_URL?.trim();
  return configured && /^https:\/\//.test(configured) ? configured : DEFAULT_STYLE_URL;
}

/** Polígono aproximado do círculo (raio em linha reta, estimativa). */
function circlePolygon(center: GeoPoint, radiusKm: number): [number, number][] {
  const points: [number, number][] = [];
  const latRad = (center.latitude * Math.PI) / 180;
  for (let i = 0; i <= 48; i++) {
    const angle = (i / 48) * 2 * Math.PI;
    const dLat = (radiusKm / 111.32) * Math.cos(angle);
    const dLng = (radiusKm / (111.32 * Math.max(0.2, Math.cos(latRad)))) * Math.sin(angle);
    points.push([center.longitude + dLng, center.latitude + dLat]);
  }
  return points;
}

export function DeliveryMap({
  origin,
  destination,
  circles = [],
  heightClassName = "h-56",
  label,
}: {
  origin: GeoPoint | null;
  destination: GeoPoint | null;
  circles?: MapCircle[];
  heightClassName?: string;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const originKey = origin ? `${origin.latitude},${origin.longitude}` : "";
  const destKey = destination ? `${destination.latitude},${destination.longitude}` : "";
  const circlesKey = circles.map((c) => `${c.label}:${c.radiusKm}`).join("|");

  useEffect(() => {
    if (!containerRef.current || (!origin && !destination)) return;
    let map: { remove: () => void } | null = null;
    let cancelled = false;
    const failTimer = window.setTimeout(() => {
      if (!cancelled) setFailed((f) => f || !loadedRef.current);
    }, 12000);
    const loadedRef = { current: false };
    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        if (cancelled || !containerRef.current) return;
        const center = destination ?? origin!;
        const instance = new maplibre.Map({
          container: containerRef.current,
          style: mapStyleUrl(),
          center: [center.longitude, center.latitude],
          zoom: 13,
          attributionControl: { compact: true },
        });
        map = instance;
        instance.on("error", () => {
          if (!loadedRef.current && !cancelled) setFailed(true);
        });
        instance.on("load", () => {
          if (cancelled) return;
          loadedRef.current = true;
          setLoaded(true);
          setFailed(false);
          for (const [index, circle] of circles.entries()) {
            const id = `zona-raio-${index}`;
            instance.addSource(id, {
              type: "geojson",
              data: {
                type: "Feature",
                properties: { label: circle.label },
                geometry: {
                  type: "Polygon",
                  coordinates: [circlePolygon(circle.center, circle.radiusKm)],
                },
              },
            });
            instance.addLayer({
              id: `${id}-fill`,
              type: "fill",
              source: id,
              paint: { "fill-color": "#15803d", "fill-opacity": 0.12 },
            });
            instance.addLayer({
              id: `${id}-line`,
              type: "line",
              source: id,
              paint: { "line-color": "#15803d", "line-width": 2 },
            });
          }
          if (origin) {
            new maplibre.Marker({ color: "#111827" })
              .setLngLat([origin.longitude, origin.latitude])
              .setPopup(new maplibre.Popup({ offset: 24 }).setText("Restaurante"))
              .addTo(instance);
          }
          if (destination) {
            new maplibre.Marker({ color: "#15803d" })
              .setLngLat([destination.longitude, destination.latitude])
              .setPopup(new maplibre.Popup({ offset: 24 }).setText("Endereço de entrega"))
              .addTo(instance);
          }
          const points = [origin, destination].filter((p): p is GeoPoint => !!p);
          if (points.length > 1) {
            const bounds = new maplibre.LngLatBounds();
            for (const p of points) bounds.extend([p.longitude, p.latitude]);
            instance.fitBounds(bounds, { padding: 48, maxZoom: 15 });
          }
        });
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(failTimer);
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originKey, destKey, circlesKey]);

  if (!origin && !destination) return null;
  return (
    <figure className="overflow-hidden rounded-2xl border border-[var(--kg-border)] bg-[var(--kg-surface)]">
      <div
        ref={containerRef}
        role="img"
        aria-label={label}
        className={`${heightClassName} w-full ${failed && !loaded ? "hidden" : ""}`}
      />
      {failed && !loaded && (
        <p className="px-4 py-6 text-center text-base text-[var(--kg-muted)]" role="status">
          O mapa não carregou agora. O endereço e a taxa continuam valendo normalmente.
        </p>
      )}
      <figcaption className="px-3 py-2 text-sm text-[var(--kg-muted)]">
        Mapa © OpenStreetMap contributors · OpenFreeMap. Raio em linha reta (estimativa).
      </figcaption>
    </figure>
  );
}
