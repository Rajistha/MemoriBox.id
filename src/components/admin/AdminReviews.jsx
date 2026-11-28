'use client';

import React, { useState, useEffect } from 'react';
import ErrorState from '@/components/ui/ErrorState';
import CustomListbox from '@/components/ui/CustomListbox';
import { Skeleton } from '@/components/ui/Skeleton';
import { useModal } from '@/components/ui/ModalProvider';
import { PageHeader, Btn, Field, IconButton, EmptyBlock, ModalForm } from '@/components/admin/PhotoboxUi';
import { supabase } from '@/lib/supabase';
import toast from 'react-hot-toast';
import { FiTrash2, FiPlus, FiStar, FiEdit2, FiMessageSquare } from 'react-icons/fi';
import { format } from 'date-fns';

const PREDEFINED_TYPES = ['Wedding', 'Birthday', 'Corporate Event', 'Graduation', 'Engagement', 'Event Campus', 'Lainnya'];
const TYPE_OPTIONS = PREDEFINED_TYPES.map((t) => ({ value: t, label: t }));

/** Deretan bintang. Tanpa `onChange` hanya menampilkan; dengan `onChange` bintang bisa dipilih. */
function Stars({ value, onChange, size = 15 }) {
  return (
    <div className="flex items-center gap-0.5" role={onChange ? 'radiogroup' : 'img'} aria-label={`Rating ${value} dari 5`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const icon = <FiStar size={size} className={star <= value ? 'fill-yellow-400 text-yellow-400' : 'text-ink-300'} aria-hidden="true" />;
        return onChange ? (
          <button key={star} type="button" role="radio" aria-checked={star === value} aria-label={`${star} bintang`} onClick={() => onChange(star)} className="size-10 flex items-center justify-center rounded-lg hover:bg-yellow-50 cursor-pointer">
            {icon}
          </button>
        ) : (
          <span key={star}>{icon}</span>
        );
      })}
    </div>
  );
}

/** Form tambah / ubah ulasan klien (isi modal). */
function ReviewForm({ review, onCancel, onSaved }) {
  const isCustom = review && review.event_type && !PREDEFINED_TYPES.includes(review.event_type);
  const [clientName, setClientName] = useState(review?.client_name || '');
  const [eventType, setEventType] = useState(review ? (isCustom ? 'Lainnya' : review.event_type || 'Wedding') : 'Wedding');
  const [customType, setCustomType] = useState(isCustom ? review.event_type : '');
  const [rating, setRating] = useState(review?.rating || 5);
  const [comment, setComment] = useState(review?.comment || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!clientName.trim() || !comment.trim()) return setError('Nama klien dan komentar wajib diisi.');
    if (eventType === 'Lainnya' && !customType.trim()) return setError('Sebutkan jenis acaranya.');
    setError('');
    setBusy(true);
    const payload = {
      client_name: clientName.trim(),
      event_type: eventType === 'Lainnya' ? customType.trim() : eventType,
      rating,
      comment: comment.trim(),
    };
    try {
      if (review) {
        const { error: updateError } = await supabase.from('reviews').update(payload).eq('id', review.id);
        if (updateError) throw updateError;
        toast.success('Ulasan klien diperbarui');
        onSaved({ ...review, ...payload });
      } else {
        const { data, error: insertError } = await supabase.from('reviews').insert([payload]).select().single();
        if (insertError) throw insertError;
        toast.success('Ulasan klien ditambahkan');
        onSaved(data);
      }
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan ulasan.');
      setBusy(false);
    }
  };

  return (
    <ModalForm title={review ? 'Ubah Ulasan' : 'Tambah Ulasan'} subtitle="Ulasan tampil di situs publik." onSubmit={submit} onCancel={onCancel} busy={busy} saveLabel="Simpan ulasan" error={error}>
      <Field label="Nama klien / instansi *" value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Misal: Cindy Paramitha & Arya Pratama" autoFocus />
      <CustomListbox label="Jenis acara" options={TYPE_OPTIONS} value={eventType} onChange={setEventType} />
      {eventType === 'Lainnya' && <Field label="Sebutkan jenis acara *" value={customType} onChange={(e) => setCustomType(e.target.value)} placeholder="Misal: Reuni Akbar, Arisan Keluarga" />}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-ink-700 tracking-wide">Rating bintang</span>
        <div className="flex items-center gap-2">
          <Stars value={rating} onChange={setRating} size={22} />
          <span className="text-xs font-bold text-ink-700">{rating} dari 5</span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="review-comment" className="text-xs font-bold text-ink-700 tracking-wide">Isi ulasan *</label>
        <textarea
          id="review-comment"
          rows={4}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Ceritakan pengalaman kepuasan klien terhadap photobooth Memoribox..."
          className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-surface text-sm text-ink-900 placeholder:text-ink-300 resize-y focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
        />
      </div>
    </ModalForm>
  );
}

export default function AdminReviews() {
  const { confirm, open } = useModal();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const fetchReviews = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('reviews').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setReviews(data || []);
    } catch (error) {
      console.warn('Reviews load error:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      await fetchReviews();
    };
    init();
  }, []);

  const handleDelete = async (rev) => {
    const ok = await confirm({
      title: 'Hapus ulasan ini?',
      message: `Ulasan dari "${rev.client_name}" akan dihapus permanen dari website.`,
      confirmText: 'Hapus',
      tone: 'danger',
    });
    if (!ok) return;
    const { error } = await supabase.from('reviews').delete().eq('id', rev.id);
    if (error) {
      toast.error('Gagal menghapus ulasan');
      return;
    }
    setReviews((prev) => prev.filter((r) => r.id !== rev.id));
    toast.success('Ulasan klien dihapus');
  };

  const handleSaved = (saved) => {
    setReviews((prev) => (prev.some((r) => r.id === saved.id) ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev]));
  };

  // Form tambah/ubah ulasan tampil sebagai modal (bottom sheet di layar sempit).
  const openForm = (review) =>
    open((close) => <ReviewForm review={review} onCancel={close} onSaved={(saved) => { handleSaved(saved); close(); }} />, { size: 'md' });

  return (
    <div className="space-y-4 pb-24 lg:pb-0">
      <PageHeader title="Ulasan" subtitle="Ulasan pelanggan yang tampil di situs publik." actions={<Btn icon={FiPlus} onClick={() => openForm(null)} className="shrink-0">Tambah Ulasan</Btn>} />

      {loadError ? (
        <ErrorState title="Gagal memuat ulasan" onRetry={fetchReviews} />
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <EmptyBlock icon={FiMessageSquare} title="Belum ada ulasan" text='Klik "Tambah Ulasan" untuk menambahkan ulasan pertama.' />
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {reviews.map((rev) => (
            <li key={rev.id} className="bg-white border border-line rounded-xl p-4 flex flex-col justify-between gap-3 min-w-0">
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <Stars value={rev.rating || 5} />
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-bg text-ink-700 border border-line truncate">{rev.event_type}</span>
                </div>
                <p className="text-sm text-ink-700 italic leading-relaxed break-words">&ldquo;{rev.comment}&rdquo;</p>
              </div>
              <div className="pt-3 border-t border-line flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-ink-900 font-heading truncate">{rev.client_name}</p>
                  <p className="text-xs text-ink-500">{rev.created_at ? format(new Date(rev.created_at), 'dd MMM yyyy') : 'Terverifikasi'}</p>
                </div>
                <div className="flex items-center shrink-0">
                  <IconButton icon={FiEdit2} label={`Ubah ulasan ${rev.client_name}`} onClick={() => openForm(rev)} />
                  <IconButton icon={FiTrash2} label={`Hapus ulasan ${rev.client_name}`} tone="danger" onClick={() => handleDelete(rev)} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
