import { LoadingSkeleton } from "@/components/ui/loading-skeleton";

/** Carregamento imediato da area (esqueleto discreto, Parte B). */
export default function SettingsLoading() {
  return <LoadingSkeleton label="Carregando configurações…" variant="form" />;
}
