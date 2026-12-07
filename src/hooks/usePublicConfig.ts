import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getPublicAppConfig } from "@/lib/appConfig.functions";
import { DEFAULT_SETTINGS, publicConfig, type PublicConfig } from "@/lib/appSettings";

const FALLBACK = publicConfig(DEFAULT_SETTINGS);

/** Owner-set daily limits and maintenance notice; shipped defaults until loaded or if loading fails. */
export function usePublicConfig(): PublicConfig {
  const fetchConfig = useServerFn(getPublicAppConfig);
  const { data } = useQuery({ queryKey: ["public-app-config"], queryFn: () => fetchConfig(), staleTime: 60_000, retry: 1 });
  return data ?? FALLBACK;
}
