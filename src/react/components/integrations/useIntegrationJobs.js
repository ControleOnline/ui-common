import {useCallback, useEffect, useRef, useState} from 'react';

import {api} from '@controleonline/ui-common/src/api';

// Common queue of the integrations (api-platform-integration#176): heavy work is only recorded by the
// request; the imports worker runs it and the screen follows the job state.
export const JOB_STATE_LABELS = {
  queued: 'Na fila',
  processing: 'Processando',
  done: 'Concluido',
  error: 'Erro',
};

export const isJobRunning = job =>
  job?.state === 'queued' || job?.state === 'processing';

const POLL_INTERVAL_MS = 4000;
const WAIT_TIMEOUT_MS = 15 * 60 * 1000;

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export default function useIntegrationJobs(providerKey, providerId, {types = null} = {}) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const mounted = useRef(true);
  const typeFilter = Array.isArray(types) ? types.join(',') : '';

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!providerKey || !providerId) {
      setJobs([]);
      return [];
    }
    setLoading(true);
    try {
      const response = await api.fetch(`/marketplace/integrations/${providerKey}/jobs`, {
        params: {provider_id: providerId, limit: 20},
      });
      let list = Array.isArray(response?.jobs) ? response.jobs : [];
      if (typeFilter) {
        const allowed = typeFilter.split(',');
        list = list.filter(job => allowed.includes(job.type));
      }
      if (mounted.current) setJobs(list);
      return list;
    } catch {
      return [];
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [providerId, providerKey, typeFilter]);

  const enqueue = useCallback(
    async (type, params = {}) => {
      const job = await api.fetch(`/marketplace/integrations/${providerKey}/jobs`, {
        method: 'POST',
        body: {provider_id: providerId, type, params},
      });
      await refresh();
      return job;
    },
    [providerId, providerKey, refresh],
  );

  // Follows one job until the worker finishes it (done or error).
  const waitFor = useCallback(
    async job => {
      const id = job?.id;
      if (!id) return job;
      const startedAt = Date.now();
      let current = job;
      while (isJobRunning(current) && Date.now() - startedAt < WAIT_TIMEOUT_MS) {
        await sleep(POLL_INTERVAL_MS);
        if (!mounted.current) return current;
        try {
          current = await api.fetch(`/marketplace/integrations/${providerKey}/jobs/${id}`, {
            params: {provider_id: providerId},
          });
        } catch {
          // keep polling: the worker may still be running
        }
      }
      await refresh();
      return current;
    },
    [providerId, providerKey, refresh],
  );

  const running = jobs.some(isJobRunning);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refresh, running]);

  return {jobs, loading, running, refresh, enqueue, waitFor};
}
