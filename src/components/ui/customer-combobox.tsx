'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { searchCustomersForPicker } from '@/app/actions/merchant';
import { SearchableSelect, type SearchableOption } from './searchable-select';

export interface PickerCustomer {
  id: string;
  name: string;
  phone?: string | null;
  company?: string | null;
  tgUsername?: string | null;
}

export function CustomerCombobox({
  customers,
  value,
  onChange,
  onCreateNew,
  placeholder = 'ابحث واختر العميل...',
  disabled = false,
  className = '',
}: {
  customers: PickerCustomer[];
  value: string;
  onChange: (customerId: string, customer?: PickerCustomer) => void;
  onCreateNew?: () => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [remoteResults, setRemoteResults] = useState<PickerCustomer[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selectedCache, setSelectedCache] = useState<PickerCustomer | null>(null);
  const debounceRef = useRef<number | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const handleSearchChange = useCallback((rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    if (!trimmed) {
      setRemoteResults(null);
      setSearching(false);
      return;
    }

    setSearching(true);
    debounceRef.current = window.setTimeout(async () => {
      const currentReq = ++reqIdRef.current;
      try {
        const res = await searchCustomersForPicker(trimmed);
        if (currentReq !== reqIdRef.current) return;
        if (res.success) {
          setRemoteResults(res.customers);
        }
      } finally {
        if (currentReq === reqIdRef.current) {
          setSearching(false);
        }
      }
    }, 220);
  }, []);

  const mergedCustomers = useMemo(() => {
    const map = new Map<string, PickerCustomer>();
    for (const c of remoteResults ?? customers) {
      map.set(c.id, c);
    }
    if (remoteResults) {
      for (const c of customers) {
        if (!map.has(c.id)) map.set(c.id, c);
      }
    }
    if (selectedCache && !map.has(selectedCache.id)) {
      map.set(selectedCache.id, selectedCache);
    }
    return Array.from(map.values());
  }, [customers, remoteResults, selectedCache]);

  const options = useMemo<SearchableOption[]>(
    () =>
      mergedCustomers.map((c) => ({
        value: c.id,
        label: c.name,
        sublabel: c.phone || undefined,
        badge: c.tgUsername ? `@${c.tgUsername}` : c.company || undefined,
        searchText: `${c.name} ${c.phone || ''} ${c.company || ''} ${c.tgUsername || ''}`,
      })),
    [mergedCustomers],
  );

  const selectedCustomer = useMemo(
    () => mergedCustomers.find((c) => c.id === value) ?? (selectedCache?.id === value ? selectedCache : null),
    [mergedCustomers, value, selectedCache],
  );

  return (
    <SearchableSelect
      options={options}
      value={value}
      onChange={(nextId) => {
        const found = mergedCustomers.find((c) => c.id === nextId);
        if (found) setSelectedCache(found);
        onChange(nextId, found);
      }}
      onSearchChange={handleSearchChange}
      loading={searching}
      disabled={disabled}
      placeholder={placeholder}
      searchPlaceholder="ابحث باسم العميل، رقم الهاتف، أو @يوزر تيليجرام..."
      emptyText="لم يتم العثور على عميل مطابق."
      selectedFallbackLabel={selectedCustomer?.name}
      selectedFallbackSublabel={selectedCustomer?.phone || undefined}
      footerAction={onCreateNew ? { label: 'إضافة عميل جديد', onClick: onCreateNew } : undefined}
      className={className}
      ariaLabel="اختيار العميل"
    />
  );
}
