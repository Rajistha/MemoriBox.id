'use client';

import { useState, useEffect, useCallback } from 'react';
import { photoboxApi } from '@/lib/photobox';

/**
 * Memuat daftar dari backend dengan pencarian (ditunda), halaman, dan muat ulang.
 * Untuk endpoint yang tidak berhalaman (template, sticker, splash), pakai `paged: false`: hasil berupa { content }.
 */
export function usePhotoboxList(path, { size = 10, sort, extra = {}, paged = true, search = true } = {}) {
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const extraKey = JSON.stringify(extra);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(keyword.trim());
      setPage(0);
    }, 400);
    return () => clearTimeout(t);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError('');
    const q = { ...JSON.parse(extraKey) };
    if (search) q.keyword = query;
    if (paged) Object.assign(q, { page, size, sort });
    photoboxApi(path, { query: q, signal: controller.signal })
      .then((res) => {
        setResult(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError(err?.message || 'Gagal memuat data.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [path, query, page, size, sort, paged, search, extraKey, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const reset = useCallback(() => {
    setPage(0);
    setReloadKey((k) => k + 1);
  }, []);

  return {
    keyword,
    setKeyword,
    query,
    page,
    setPage,
    items: result?.content || [],
    totalPages: result?.page?.totalPages ?? 1,
    totalElements: result?.page?.totalElements ?? (result?.content || []).length,
    loading,
    error,
    reload,
    reset,
  };
}

export default usePhotoboxList;
