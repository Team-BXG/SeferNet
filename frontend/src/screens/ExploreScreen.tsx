import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import Header from '../components/Header';
import ImagePickerField from '../components/ImagePickerField';
import SafetyAlertModal from '../components/SafetyAlertModal';
import SearchBar from '../components/SearchBar';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  InputField,
  LoadingState,
  ModalShell,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api, ApiError, resolveMediaUrl } from '../services/api';
import { COLORS, RADII } from '../theme/tokens';
import { CommunityEvent, LostFoundReport, MarketplaceListing, SafetyReport } from '../types';

type ExploreTab = 'search' | 'marketplace' | 'lost_found' | 'safety' | 'events';

export default function ExploreScreen({ route, navigation }: any) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ExploreTab>('marketplace');
  const [query, setQuery] = useState('');
  const [searchScope, setSearchScope] = useState('all');
  const [searchResults, setSearchResults] = useState<Record<string, any[]> | null>(null);

  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [mktType, setMktType] = useState<'ALL' | 'GOODS' | 'SERVICE'>('ALL');
  const [mktSort, setMktSort] = useState<'recent' | 'price_asc' | 'price_desc'>('recent');

  const [lostFound, setLostFound] = useState<LostFoundReport[]>([]);
  const [lfFilter, setLfFilter] = useState<'ALL' | 'LOST' | 'FOUND'>('ALL');

  const [safetyAlerts, setSafetyAlerts] = useState<SafetyReport[]>([]);
  const [events, setEvents] = useState<CommunityEvent[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create modals
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [mktCreateOpen, setMktCreateOpen] = useState(false);
  const [lfCreateOpen, setLfCreateOpen] = useState(false);
  const [eventCreateOpen, setEventCreateOpen] = useState(false);

  // Marketplace form
  const [mktFormType, setMktFormType] = useState<'GOODS' | 'SERVICE'>('GOODS');
  const [mktCategory, setMktCategory] = useState('Food & Produce');
  const [mktTitle, setMktTitle] = useState('');
  const [mktPrice, setMktPrice] = useState('');
  const [mktPickup, setMktPickup] = useState('');
  const [mktDesc, setMktDesc] = useState('');
  const [mktImageUrl, setMktImageUrl] = useState<string | null>(null);
  const [selectedListing, setSelectedListing] = useState<MarketplaceListing | null>(null);

  // Lost & Found form
  const [lfFormType, setLfFormType] = useState<'LOST' | 'FOUND'>('LOST');
  const [lfCategory, setLfCategory] = useState('KEYS');
  const [lfTitle, setLfTitle] = useState('');
  const [lfArea, setLfArea] = useState('');
  const [lfDesc, setLfDesc] = useState('');
  const [lfImageUrl, setLfImageUrl] = useState<string | null>(null);
  const [lfPrompt, setLfPrompt] = useState('');

  // Event form
  const [evCategory, setEvCategory] = useState('CLEANUP');
  const [evTitle, setEvTitle] = useState('');
  const [evVenue, setEvVenue] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evHoursFromNow, setEvHoursFromNow] = useState('24');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (route?.params?.initialTab) setActiveTab(route.params.initialTab);
    if (route?.params?.initialQuery) setQuery(route.params.initialQuery);
    if (route?.params?.openCreate) {
      if (route.params.initialTab === 'marketplace') setMktCreateOpen(true);
      if (route.params.initialTab === 'lost_found') setLfCreateOpen(true);
      if (route.params.initialTab === 'events') setEventCreateOpen(true);
    }
  }, [route?.params]);

  const loadTabData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      if (activeTab === 'search') {
        if (query.trim().length >= 2) {
          const res = await api.searchAll(query.trim(), searchScope);
          setSearchResults(res);
        } else {
          setSearchResults(null);
        }
      } else if (activeTab === 'marketplace') {
        const res = await api.listMarketplace({
          listing_type: mktType === 'ALL' ? undefined : mktType,
          q: query.trim() || undefined,
          sort: mktSort,
        });
        setListings(res.items);
      } else if (activeTab === 'lost_found') {
        const res = await api.listLostFound({
          report_type: lfFilter === 'ALL' ? undefined : lfFilter,
        });
        setLostFound(res.items);
      } else if (activeTab === 'safety') {
        const res = await api.listSafetyAlerts();
        setSafetyAlerts(res.items);
      } else if (activeTab === 'events') {
        const res = await api.listEvents();
        setEvents(res.items);
      }
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Failed to load neighborhood records.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, query, searchScope, mktType, mktSort, lfFilter]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const handleCreateListing = async () => {
    setFormError(null);
    if (mktTitle.trim().length < 3 || mktDesc.trim().length < 8 || mktPickup.trim().length < 2) {
      setFormError('Title, pickup area, and description (min 8 chars) are required.');
      return;
    }
    setSubmitting(true);
    try {
      await api.createListing({
        listing_type: mktFormType,
        category: mktCategory.trim(),
        title: mktTitle.trim(),
        description: mktDesc.trim(),
        price_etb: mktPrice.trim() ? Number(mktPrice.trim()) : null,
        is_negotiable: true,
        pickup_area: mktPickup.trim(),
        image_url: mktImageUrl,
      });
      setMktCreateOpen(false);
      setMktTitle('');
      setMktPrice('');
      setMktPickup('');
      setMktDesc('');
      setMktImageUrl(null);
      await loadTabData();
    } catch (e: any) {
      setFormError(e instanceof ApiError ? e.message : 'Could not publish listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContactSeller = async (listing: MarketplaceListing) => {
    try {
      const conv = await api.contactSeller(listing.id);
      setSelectedListing(null);
      navigation.navigate('Chats', { openConversationId: conv.id, initialCategory: 'MARKETPLACE' });
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not open seller chat.');
    }
  };

  const handleUpdateListingStatus = async (listingId: string, status: string) => {
    try {
      await api.updateListing(listingId, { listing_status: status });
      setSelectedListing(null);
      await loadTabData();
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Failed to update status.');
    }
  };

  const handleCreateLostFound = async () => {
    setFormError(null);
    if (lfTitle.trim().length < 3 || lfDesc.trim().length < 8 || lfArea.trim().length < 2) {
      setFormError('Title, approximate area, and description are required.');
      return;
    }
    setSubmitting(true);
    try {
      await api.createLostFound({
        report_type: lfFormType,
        item_category: lfCategory,
        title: lfTitle.trim(),
        description: lfDesc.trim(),
        area_text: lfArea.trim(),
        image_url: lfImageUrl,
        ownership_prompt: lfPrompt.trim() || undefined,
      });
      setLfCreateOpen(false);
      setLfTitle('');
      setLfArea('');
      setLfDesc('');
      setLfImageUrl(null);
      setLfPrompt('');
      await loadTabData();
    } catch (e: any) {
      setFormError(e instanceof ApiError ? e.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContactLostFound = async (item: LostFoundReport) => {
    try {
      const conv = await api.openChat({
        recipient_id: item.reporter.id,
        category: 'LOST_FOUND',
        context_type: 'LOST_FOUND',
        context_id: item.id,
        context_title: item.title,
        initial_message: `Hello, regarding your ${item.report_type.toLowerCase()} item report: ${item.title}`,
      });
      navigation.navigate('Chats', { openConversationId: conv.id, initialCategory: 'LOST_FOUND' });
    } catch (e: any) {
      setError(e instanceof ApiError ? e.message : 'Could not message reporter.');
    }
  };

  const handleCreateEvent = async () => {
    setFormError(null);
    if (evTitle.trim().length < 3 || evVenue.trim().length < 2 || evDesc.trim().length < 8) {
      setFormError('Title, venue, and description are required.');
      return;
    }
    const hrs = Math.max(1, Number(evHoursFromNow) || 24);
    const start = new Date(Date.now() + hrs * 3600 * 1000);
    const end = new Date(start.getTime() + 3 * 3600 * 1000);
    setSubmitting(true);
    try {
      await api.createEvent({
        category: evCategory,
        title: evTitle.trim(),
        description: evDesc.trim(),
        venue_name: evVenue.trim(),
        start_at: start.toISOString(),
        end_at: end.toISOString(),
      });
      setEventCreateOpen(false);
      setEvTitle('');
      setEvVenue('');
      setEvDesc('');
      await loadTabData();
    } catch (e: any) {
      setFormError(e instanceof ApiError ? e.message : 'Could not create event.');
    } finally {
      setSubmitting(false);
    }
  };

  const flatSearchHits = searchResults
    ? Object.values(searchResults).flat()
    : [];

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header onOpenProfile={() => navigation.navigate('Me')} />
      <SearchBar
        value={query}
        onChangeText={setQuery}
        onSubmit={() => {
          if (activeTab !== 'search' && activeTab !== 'marketplace') setActiveTab('search');
          else loadTabData();
        }}
        onClear={() => setSearchResults(null)}
        placeholder="Search services, goods, lost items, safety, events..."
      />

      <View style={styles.tabsWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {[
            { key: 'marketplace', label: 'Marketplace' },
            { key: 'lost_found', label: 'Lost & Found' },
            { key: 'safety', label: 'Safety' },
            { key: 'events', label: 'Events' },
            { key: 'search', label: 'Unified Search' },
          ].map((tb) => (
            <Chip
              key={tb.key}
              testID={`explore-tab-${tb.key}`}
              label={tb.label}
              active={activeTab === tb.key}
              onPress={() => setActiveTab(tb.key as ExploreTab)}
            />
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {error ? <ErrorBanner message={error} onRetry={loadTabData} /> : null}

        {/* TAB 1: MARKETPLACE (No payments/delivery) */}
        {activeTab === 'marketplace' ? (
          <>
            <View style={styles.actionHeader}>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Chip label="All" active={mktType === 'ALL'} onPress={() => setMktType('ALL')} />
                <Chip label="Goods" active={mktType === 'GOODS'} onPress={() => setMktType('GOODS')} />
                <Chip label="Services" active={mktType === 'SERVICE'} onPress={() => setMktType('SERVICE')} />
                <Chip
                  label={mktSort === 'price_asc' ? 'Price ↑' : mktSort === 'price_desc' ? 'Price ↓' : 'Newest'}
                  active={mktSort !== 'recent'}
                  onPress={() =>
                    setMktSort((s) => (s === 'recent' ? 'price_asc' : s === 'price_asc' ? 'price_desc' : 'recent'))
                  }
                />
              </View>
              <Button title="+ Post Listing" onPress={() => { setFormError(null); setMktCreateOpen(true); }} />
            </View>
            <Text style={styles.policyNote}>
              Local classifieds for discovery & neighbor messaging only. No in-app payments or delivery.
            </Text>

            {loading ? (
              <LoadingState />
            ) : listings.length === 0 ? (
              <EmptyState icon="shopping-bag" title="No listings match" subtitle="Post goods or local services in ETB." />
            ) : (
              <View style={{ gap: 12 }}>
                {listings.map((item) => (
                  <Card key={item.id}>
                    <TouchableOpacity onPress={() => setSelectedListing(item)}>
                      <View style={styles.rowBetween}>
                        <StatusBadge status={item.listing_status} />
                        <Text style={styles.priceTag}>
                          {item.price_etb !== null && item.price_etb !== undefined
                            ? `${Number(item.price_etb).toLocaleString()} ETB`
                            : 'Negotiable'}
                        </Text>
                      </View>
                      <Text style={styles.itemTitle}>{item.title}</Text>
                      <Text style={styles.itemMeta}>
                        {item.listing_type} • {item.category} • Pickup: {item.pickup_area}
                      </Text>
                      <Text style={styles.itemDesc} numberOfLines={2}>
                        {item.description}
                      </Text>
                      {resolveMediaUrl(item.image_url) ? (
                        <Image source={{ uri: resolveMediaUrl(item.image_url)! }} style={styles.cardThumb} resizeMode="cover" />
                      ) : null}
                    </TouchableOpacity>
                    <View style={styles.cardFooter}>
                      <Text style={styles.sellerName}>Seller: {item.seller.full_name}</Text>
                      {item.seller.id !== user?.id && item.listing_status === 'AVAILABLE' ? (
                        <Button
                          title="Contact Seller"
                          variant="secondary"
                          icon="message-square"
                          onPress={() => handleContactSeller(item)}
                        />
                      ) : null}
                    </View>
                  </Card>
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* TAB 2: LOST & FOUND */}
        {activeTab === 'lost_found' ? (
          <>
            <View style={styles.actionHeader}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Chip label="All" active={lfFilter === 'ALL'} onPress={() => setLfFilter('ALL')} />
                <Chip label="Lost" active={lfFilter === 'LOST'} onPress={() => setLfFilter('LOST')} />
                <Chip label="Found" active={lfFilter === 'FOUND'} onPress={() => setLfFilter('FOUND')} />
              </View>
              <Button title="+ Report Item" onPress={() => { setFormError(null); setLfCreateOpen(true); }} />
            </View>

            {loading ? (
              <LoadingState />
            ) : lostFound.length === 0 ? (
              <EmptyState icon="search" title="No lost or found reports" subtitle="Report misplaced keys, IDs, or found items." />
            ) : (
              <View style={{ gap: 12 }}>
                {lostFound.map((lf) => (
                  <Card key={lf.id}>
                    <View style={styles.rowBetween}>
                      <StatusBadge
                        status={lf.report_type === 'LOST' ? 'HIGH' : 'ACTIVE'}
                        labelOverride={`${lf.report_type} • ${lf.item_category}`}
                      />
                      <StatusBadge status={lf.lifecycle_status} />
                    </View>
                    <Text style={styles.itemTitle}>{lf.title}</Text>
                    <Text style={styles.itemMeta}>Area: {lf.area_text} • By {lf.reporter.full_name}</Text>
                    <Text style={styles.itemDesc}>{lf.description}</Text>
                    {resolveMediaUrl(lf.image_url) ? (
                      <Image source={{ uri: resolveMediaUrl(lf.image_url)! }} style={styles.cardThumb} resizeMode="cover" />
                    ) : null}
                    {lf.ownership_prompt ? (
                      <Text style={styles.promptNote}>Verification Question: {lf.ownership_prompt}</Text>
                    ) : null}
                    <View style={styles.cardFooter}>
                      {lf.reporter.id === user?.id ? (
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {lf.lifecycle_status === 'OPEN' ? (
                            <Button
                              title="Mark Claimed"
                              variant="secondary"
                              onPress={() => api.updateLostFoundStatus(lf.id, 'CLAIMED').then(loadTabData)}
                            />
                          ) : null}
                          {lf.lifecycle_status !== 'RESOLVED' && lf.lifecycle_status !== 'EXPIRED' ? (
                            <Button
                              title="Mark Resolved"
                              onPress={() => api.updateLostFoundStatus(lf.id, 'RESOLVED').then(loadTabData)}
                            />
                          ) : null}
                        </View>
                      ) : (
                        <Button
                          title="Contact Reporter"
                          variant="secondary"
                          icon="message-square"
                          onPress={() => handleContactLostFound(lf)}
                        />
                      )}
                    </View>
                  </Card>
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* TAB 3: SAFETY */}
        {activeTab === 'safety' ? (
          <>
            <View style={styles.actionHeader}>
              <Text style={styles.tabHeading}>Neighborhood Safety Advisories</Text>
              <Button
                title="+ Submit Alert"
                variant="danger"
                icon="alert-triangle"
                onPress={() => setSafetyModalOpen(true)}
              />
            </View>
            {loading ? (
              <LoadingState />
            ) : safetyAlerts.length === 0 ? (
              <EmptyState icon="shield" title="No active safety alerts" subtitle="All reported neighborhood hazards appear here." />
            ) : (
              <View style={{ gap: 12 }}>
                {safetyAlerts.map((s) => (
                  <Card key={s.id}>
                    <View style={styles.rowBetween}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <StatusBadge status={s.verification_status} />
                        <StatusBadge status={s.severity} />
                      </View>
                      <StatusBadge status={s.lifecycle_status} />
                    </View>
                    <Text style={styles.itemTitle}>{s.title}</Text>
                    <Text style={styles.itemMeta}>
                      Area: {s.area_text} • {s.is_anonymous_public && !s.reporter ? 'Anonymous Neighbor' : s.reporter?.full_name}
                    </Text>
                    <Text style={styles.itemDesc}>{s.description}</Text>
                    {resolveMediaUrl(s.image_url) ? (
                      <Image source={{ uri: resolveMediaUrl(s.image_url)! }} style={styles.cardThumb} resizeMode="cover" />
                    ) : null}
                    {s.moderator_note ? (
                      <Text style={styles.modNote}>Moderator Note: {s.moderator_note}</Text>
                    ) : null}
                  </Card>
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* TAB 4: EVENTS */}
        {activeTab === 'events' ? (
          <>
            <View style={styles.actionHeader}>
              <Text style={styles.tabHeading}>Community Events</Text>
              <Button title="+ Create Event" onPress={() => { setFormError(null); setEventCreateOpen(true); }} />
            </View>
            {loading ? (
              <LoadingState />
            ) : events.length === 0 ? (
              <EmptyState icon="calendar" title="No scheduled events" subtitle="Create a cleanup, meeting, or cultural gathering." />
            ) : (
              <View style={{ gap: 12 }}>
                {events.map((ev) => (
                  <Card key={ev.id}>
                    <View style={styles.rowBetween}>
                      <StatusBadge status={ev.status} labelOverride={`${ev.category} • ${ev.status}`} />
                      <Text style={styles.itemMeta}>{new Date(ev.start_at).toLocaleString()}</Text>
                    </View>
                    <Text style={styles.itemTitle}>{ev.title}</Text>
                    <Text style={styles.itemMeta}>
                      Venue: {ev.venue_name} • Organizer: {ev.organizer.full_name}
                    </Text>
                    <Text style={styles.itemDesc}>{ev.description}</Text>
                    <View style={styles.cardFooter}>
                      <Text style={styles.sellerName}>
                        Going: {ev.going_count} • Interested: {ev.interested_count}
                      </Text>
                      {ev.status === 'SCHEDULED' ? (
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <Button
                            title={ev.my_rsvp === 'GOING' ? 'Going ✓' : 'Going'}
                            variant={ev.my_rsvp === 'GOING' ? 'primary' : 'secondary'}
                            onPress={() => api.rsvpEvent(ev.id, 'GOING').then(loadTabData)}
                          />
                          <Button
                            title="Interested"
                            variant={ev.my_rsvp === 'INTERESTED' ? 'primary' : 'ghost'}
                            onPress={() => api.rsvpEvent(ev.id, 'INTERESTED').then(loadTabData)}
                          />
                        </View>
                      ) : null}
                    </View>
                  </Card>
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* TAB 5: UNIFIED SEARCH */}
        {activeTab === 'search' ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {[
                { key: 'all', label: 'All' },
                { key: 'posts', label: 'Updates' },
                { key: 'coordination', label: 'Edir/Ekub' },
                { key: 'marketplace', label: 'Marketplace' },
                { key: 'lost_found', label: 'Lost & Found' },
                { key: 'safety', label: 'Safety' },
                { key: 'events', label: 'Events' },
              ].map((sc) => (
                <Chip key={sc.key} label={sc.label} active={searchScope === sc.key} onPress={() => setSearchScope(sc.key)} />
              ))}
            </View>
            {loading ? (
              <LoadingState message="Searching Kebele records..." />
            ) : query.trim().length < 2 ? (
              <EmptyState icon="search" title="Enter at least 2 characters" subtitle="Search across posts, Edir/Ekub, marketplace, lost & found, safety, and events." />
            ) : flatSearchHits.length === 0 ? (
              <EmptyState icon="inbox" title={`No matches for "${query}"`} subtitle="Try another keyword or switch scope." />
            ) : (
              <View style={{ gap: 10 }}>
                {flatSearchHits.map((hit) => (
                  <TouchableOpacity
                    key={`${hit.type}-${hit.id}`}
                    onPress={() => {
                      if (hit.type === 'MARKETPLACE') setActiveTab('marketplace');
                      else if (hit.type === 'LOST_FOUND') setActiveTab('lost_found');
                      else if (hit.type === 'SAFETY') setActiveTab('safety');
                      else if (hit.type === 'EVENT') setActiveTab('events');
                      else if (hit.type === 'COORDINATION') navigation.navigate('Coordination');
                      else navigation.navigate('Feed');
                    }}
                  >
                    <Card>
                      <View style={styles.rowBetween}>
                        <StatusBadge status="ACTIVE" labelOverride={`${hit.type} • ${hit.category}`} />
                        <Feather name="chevron-right" size={16} color={COLORS.textLight} />
                      </View>
                      <Text style={styles.itemTitle}>{hit.title}</Text>
                      <Text style={styles.itemDesc}>{hit.snippet}</Text>
                    </Card>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        ) : null}
      </ScrollView>

      <SafetyAlertModal visible={safetyModalOpen} onClose={() => setSafetyModalOpen(false)} onSubmitted={loadTabData} />

      {/* Listing Detail Modal */}
      <ModalShell visible={Boolean(selectedListing)} title={selectedListing?.title || ''} onClose={() => setSelectedListing(null)}>
        {selectedListing ? (
          <>
            <View style={styles.rowBetween}>
              <StatusBadge status={selectedListing.listing_status} />
              <Text style={styles.priceTag}>
                {selectedListing.price_etb != null ? `${Number(selectedListing.price_etb).toLocaleString()} ETB` : 'Negotiable'}
              </Text>
            </View>
            <Text style={[styles.itemMeta, { marginTop: 8 }]}>
              {selectedListing.listing_type} • {selectedListing.category} • Pickup: {selectedListing.pickup_area}
            </Text>
            <Text style={[styles.itemDesc, { marginVertical: 12 }]}>{selectedListing.description}</Text>
            {resolveMediaUrl(selectedListing.image_url) ? (
              <Image source={{ uri: resolveMediaUrl(selectedListing.image_url)! }} style={[styles.cardThumb, { marginBottom: 12 }]} resizeMode="cover" />
            ) : null}
            <Text style={styles.sellerName}>Seller: {selectedListing.seller.full_name}</Text>

            {selectedListing.seller.id === user?.id ? (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                <Button title="Mark Available" variant="secondary" onPress={() => handleUpdateListingStatus(selectedListing.id, 'AVAILABLE')} />
                <Button title="Mark Reserved" variant="secondary" onPress={() => handleUpdateListingStatus(selectedListing.id, 'RESERVED')} />
                <Button title="Mark Sold" onPress={() => handleUpdateListingStatus(selectedListing.id, 'SOLD')} />
              </View>
            ) : selectedListing.listing_status === 'AVAILABLE' ? (
              <Button title="Message Seller" icon="message-square" onPress={() => handleContactSeller(selectedListing)} style={{ marginTop: 14 }} />
            ) : null}
          </>
        ) : null}
      </ModalShell>

      {/* Create Listing Modal */}
      <ModalShell visible={mktCreateOpen} title="Post Marketplace Listing" onClose={() => setMktCreateOpen(false)}>
        {formError ? <ErrorBanner message={formError} /> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          <Chip label="Goods" active={mktFormType === 'GOODS'} onPress={() => setMktFormType('GOODS')} />
          <Chip label="Local Service" active={mktFormType === 'SERVICE'} onPress={() => setMktFormType('SERVICE')} />
        </View>
        <InputField label="Category *" value={mktCategory} onChangeText={setMktCategory} placeholder="Food & Produce / Home Repairs" />
        <InputField label="Title *" value={mktTitle} onChangeText={setMktTitle} placeholder="e.g., Fresh Honey from Gojjam (1 kg)" />
        <InputField label="Price (ETB)" value={mktPrice} onChangeText={setMktPrice} placeholder="e.g., 950" keyboardType="numeric" />
        <InputField label="Approximate Pickup Area *" value={mktPickup} onChangeText={setMktPickup} placeholder="e.g., Block 2 near Bakery" />
        <InputField label="Description *" value={mktDesc} onChangeText={setMktDesc} placeholder="Condition, availability, details..." multiline />
        <ImagePickerField label="Optional Listing Photo" value={mktImageUrl} onChange={setMktImageUrl} entityType="MARKETPLACE" />
        <Button title="Publish Listing" onPress={handleCreateListing} loading={submitting} />
      </ModalShell>

      {/* Create Lost & Found Modal */}
      <ModalShell visible={lfCreateOpen} title="Submit Lost or Found Report" onClose={() => setLfCreateOpen(false)}>
        {formError ? <ErrorBanner message={formError} /> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          <Chip label="Lost Item" active={lfFormType === 'LOST'} onPress={() => setLfFormType('LOST')} />
          <Chip label="Found Item" active={lfFormType === 'FOUND'} onPress={() => setLfFormType('FOUND')} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {['KEYS', 'ID_DOCUMENTS', 'ELECTRONICS', 'WALLET_BAG', 'PET', 'OTHER'].map((cat) => (
            <Chip key={cat} label={cat.replace(/_/g, ' ')} active={lfCategory === cat} onPress={() => setLfCategory(cat)} />
          ))}
        </View>
        <InputField label="Item Title *" value={lfTitle} onChangeText={setLfTitle} placeholder="e.g., Blue Keychain with 3 Keys" />
        <InputField label="Approximate Area *" value={lfArea} onChangeText={setLfArea} placeholder="e.g., Bakery Junction" />
        <InputField label="Description *" value={lfDesc} onChangeText={setLfDesc} placeholder="Do NOT include full ID or bank numbers." multiline />
        <ImagePickerField label="Optional Item Photo" value={lfImageUrl} onChange={setLfImageUrl} entityType="LOST_FOUND" />
        {lfFormType === 'FOUND' ? (
          <InputField label="Ownership Verification Question (Optional)" value={lfPrompt} onChangeText={setLfPrompt} placeholder="e.g., What symbol is on the keychain?" />
        ) : null}
        <Button title="Publish Report" onPress={handleCreateLostFound} loading={submitting} />
      </ModalShell>

      {/* Create Event Modal */}
      <ModalShell visible={eventCreateOpen} title="Create Community Event" onClose={() => setEventCreateOpen(false)}>
        {formError ? <ErrorBanner message={formError} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {['CLEANUP', 'CULTURE', 'MEETING', 'VOLUNTEER', 'SPORT', 'OTHER'].map((c) => (
            <Chip key={c} label={c} active={evCategory === c} onPress={() => setEvCategory(c)} />
          ))}
        </View>
        <InputField label="Event Title *" value={evTitle} onChangeText={setEvTitle} placeholder="e.g., Saturday Drainage Cleanup" />
        <InputField label="Venue / Area *" value={evVenue} onChangeText={setEvVenue} placeholder="e.g., Kebele 14 Main Square" />
        <InputField label="Starts in (hours from now)" value={evHoursFromNow} onChangeText={setEvHoursFromNow} keyboardType="numeric" />
        <InputField label="Description *" value={evDesc} onChangeText={setEvDesc} placeholder="Purpose, tools, agenda..." multiline />
        <Button title="Create Event" onPress={handleCreateEvent} loading={submitting} />
      </ModalShell>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  tabsWrapper: { backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.borderLight, paddingBottom: 10 },
  tabsRow: { paddingHorizontal: 16, gap: 8 },
  content: { padding: 16, paddingBottom: 40, maxWidth: 960, width: '100%', alignSelf: 'center' },
  actionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 10 },
  tabHeading: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  policyNote: { fontSize: 11, color: COLORS.textMuted, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  priceTag: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  itemTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginTop: 8 },
  itemMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  itemDesc: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19, marginTop: 6 },
  promptNote: { fontSize: 12, color: COLORS.primaryDark, fontWeight: '600', marginTop: 6 },
  modNote: { fontSize: 12, color: COLORS.info, fontWeight: '600', marginTop: 8 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    flexWrap: 'wrap',
    gap: 8,
  },
  sellerName: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  cardThumb: { width: '100%', height: 150, borderRadius: RADII.md, marginTop: 10 },
});
