"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteEvent, fetchEvents, saveEvent, updateEventStatus } from "@/app/actions/events";
import type { EventFormValues, EventRow, EventStatus } from "@/lib/schemas";
import type { SiteKey } from "@/lib/site-config";

export function useEvents(site: SiteKey, initialData?: EventRow[]) {
  return useQuery({
    queryKey: ["events", site],
    queryFn: () => fetchEvents(site),
    initialData,
  });
}

export function useSaveEvent(site: SiteKey) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      values,
      removedPosterPaths,
    }: {
      values: EventFormValues;
      removedPosterPaths?: string[];
    }) => saveEvent(values, removedPosterPaths),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events", site] });
    },
  });
}

export function useUpdateEventStatus(site: SiteKey) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: EventStatus }) =>
      updateEventStatus(id, site, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events", site] });
    },
  });
}

export function useDeleteEvent(site: SiteKey) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteEvent(id, site),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events", site] });
    },
  });
}
