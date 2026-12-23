import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Modal,
  Platform, Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet,
  Text, TextInput, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Session } from '@supabase/supabase-js';
import { supabase, supabaseConfigured } from './lib/supabase';
import type { Job, Listing } from './types';

const YELLOW = '#FFC400';
const INK = '#171717';
const MUTED = '#77736A';
const CATEGORIES = [
  { name: 'Electronics', icon: 'phone-portrait-outline', color: '#FFF2C2' },
  { name: 'Fashion', icon: 'shirt-outline', color: '#FBE5E8' },
  { name: 'Home', icon: 'home-outline', color: '#E7F0E5' },
  { name: 'Vehicles', icon: 'car-outline', color: '#E5EDFA' },
  { name: 'Property', icon: 'business-outline', color: '#F1E8FA' },
  { name: 'Food', icon: 'restaurant-outline', color: '#FCE9D9' },
  { name: 'Hotels', icon: 'bed-outline', color: '#E5F3F2' },
  { name: 'Services', icon: 'construct-outline', color: '#F0EBDD' },
];
type Tab = 'Home' | 'Explore' | 'Jobs' | 'Saved' | 'Account';

function money(value: number | null, currency = 'ETB') {
  if (value === null || value === undefined) return 'Price on request';
  return new Intl.NumberFormat('en-ET', { maximumFractionDigits: 0 }).format(value) + ' ' + currency;
}
function timeAgo(date: string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 86400000));
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}
function Icon({ name, size = 19, color = INK }: { name: keyof typeof Ionicons.glyphMap; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('Home');
  const [listings, setListings] = useState<Listing[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);

  const ensureProfile = useCallback(async (current: Session) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', current.user.id).maybeSingle();
    if (data) { setProfile(data); return; }
    const { data: created } = await supabase.from('profiles').upsert({
      id: current.user.id, role: 'job_seeker',
      full_name: current.user.user_metadata?.full_name || current.user.email?.split('@')[0] || 'ALEGN member',
    }).select().maybeSingle();
    setProfile(created || null);
  }, []);

  const load = useCallback(async (quiet = false) => {
    if (!supabaseConfigured) { setLoading(false); return; }
    if (!quiet) setLoading(true);
    const [listingResult, jobResult] = await Promise.all([
      supabase.from('listings').select('id,title,description,price,currency,category,city,image_url,created_at,seller_id')
        .eq('status', 'published').order('created_at', { ascending: false }).limit(40),
      supabase.from('jobs').select('id,title,company_name,location,employment_type,workplace_type,description,requirements,created_at')
        .eq('status', 'published').order('created_at', { ascending: false }).limit(30),
    ]);
    if (!listingResult.error) setListings((listingResult.data || []) as Listing[]);
    if (!jobResult.error) setJobs((jobResult.data || []) as Job[]);
    if (session) {
      const { data } = await supabase.from('favorites').select('listing_id').eq('user_id', session.user.id);
      setSaved((data || []).map((x: any) => x.listing_id));
      await ensureProfile(session);
    }
    setLoading(false);
    setRefreshing(false);
  }, [session, ensureProfile]);

  useEffect(() => {
    if (!supabaseConfigured) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) ensureProfile(data.session);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (next) setTimeout(() => ensureProfile(next), 0);
      else { setProfile(null); setSaved([]); }
    });
    return () => listener.subscription.unsubscribe();
  }, [ensureProfile]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => listings.filter(item => {
    const matchesCategory = category === 'All' || item.category?.toLowerCase().includes(category.toLowerCase());
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || [item.title, item.description, item.category, item.city].join(' ').toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  }), [listings, category, search]);
  const savedListings = listings.filter(item => saved.includes(item.id));

  async function toggleSaved(item: Listing) {
    if (!session) { setAuthMode('signin'); return; }
    if (saved.includes(item.id)) {
      const { error } = await supabase.from('favorites').delete().eq('user_id', session.user.id).eq('listing_id', item.id);
      if (error) Alert.alert('Could not update saved items', error.message);
      else setSaved(prev => prev.filter(id => id !== item.id));
    } else {
      const { error } = await supabase.from('favorites').insert({ user_id: session.user.id, listing_id: item.id });
      if (error) Alert.alert('Could not save listing', error.message);
      else setSaved(prev => [...prev, item.id]);
    }
  }

  async function submitAuth() {
    if (!email.trim() || password.length < 6) { Alert.alert('Check your details', 'Enter a valid email and a password with at least 6 characters.'); return; }
    setBusy(true);
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { full_name: fullName.trim() } } });
        if (error) throw error;
        if (data.session) await supabase.from('profiles').upsert({ id: data.user!.id, role: 'job_seeker', full_name: fullName.trim() || email.split('@')[0] });
        else Alert.alert('Check your email', 'We sent a confirmation link. Verify your email, then sign in.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (error) throw error;
      }
      setAuthMode(null); setPassword('');
    } catch (e: any) { Alert.alert('Account error', e.message || 'Please try again.'); }
    finally { setBusy(false); }
  }

  async function apply(job: Job) {
    if (!session) { setSelectedJob(null); setAuthMode('signin'); return; }
    if (profile?.role === 'employer') { Alert.alert('Job seeker account required', 'Switch to a job seeker account to apply.'); return; }
    const { error } = await supabase.from('applications').insert({ job_id: job.id, applicant_id: session.user.id });
    if (error) Alert.alert('Application not submitted', error.code === '23505' ? 'You have already applied for this job.' : error.message);
    else Alert.alert('Application submitted', 'Your application has been sent to the employer.');
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert('Sign out failed', error.message);
    else setTab('Home');
  }

  const refresh = () => { setRefreshing(true); load(true); };

  function ListingCard({ item }: { item: Listing }) {
    return <Pressable style={s.productCard} onPress={() => setSelectedListing(item)}>
      <View style={s.productImageWrap}>
        {item.image_url ? <Image source={{ uri: item.image_url }} style={s.productImage} /> :
          <View style={[s.productImage, s.imageFallback]}><Icon name="image-outline" size={30} color="#B7AA84" /></View>}
        <Pressable style={s.heart} onPress={(e) => { e.stopPropagation(); toggleSaved(item); }}>
          <Icon name={saved.includes(item.id) ? 'heart' : 'heart-outline'} color={saved.includes(item.id) ? '#E64C61' : INK} size={19} />
        </Pressable>
      </View>
      <View style={s.productInfo}>
        <Text numberOfLines={1} style={s.productTitle}>{item.title}</Text>
        <Text style={s.productPrice}>{money(item.price, item.currency)}</Text>
        <Text numberOfLines={1} style={s.mutedSmall}><Icon name="location-outline" size={12} color={MUTED} /> {item.city || 'Ethiopia'} · {item.category}</Text>
      </View>
    </Pressable>;
  }

  function JobCard({ job }: { job: Job }) {
    return <Pressable style={s.jobCard} onPress={() => setSelectedJob(job)}>
      <View style={s.jobIcon}><Icon name="briefcase-outline" size={21} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.jobTitle}>{job.title}</Text>
        <Text style={s.mutedSmall}>{job.company_name} · {job.location}</Text>
        <View style={s.jobMeta}><Text style={s.pill}>{job.employment_type?.replace('_', ' ') || 'Full time'}</Text><Text style={s.mutedTiny}>{timeAgo(job.created_at)}</Text></View>
      </View>
      <Icon name="chevron-forward" color="#AAA" />
    </Pressable>;
  }

  function Header({ title, subtitle }: { title: string; subtitle?: string }) {
    return <View style={s.header}>
      <View><Text style={s.brand}>ALEGN<Text style={s.brandAm}> አለኝ</Text></Text>
        {subtitle ? <Text style={s.headerSub}>{subtitle}</Text> : null}</View>
      <Pressable style={s.avatar} onPress={() => setTab('Account')}>
        {profile?.photo_url ? <Image source={{ uri: profile.photo_url }} style={s.avatarImg} /> : <Text style={s.avatarText}>{session ? (profile?.full_name || session.user.email || 'A').slice(0,1).toUpperCase() : 'A'}</Text>}
      </Pressable>
    </View>;
  }

  function SectionTitle({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
    return <View style={s.sectionTitle}><Text style={s.sectionHeading}>{title}</Text>
      {action ? <Pressable onPress={onPress}><Text style={s.seeAll}>{action}  ›</Text></Pressable> : null}</View>;
  }

  function Home() {
    return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.page} refreshControl={undefined}>
      <Header title="ALEGN" subtitle="Your marketplace, all in one place" />
      <View style={s.hero}>
        <Text style={s.heroEyebrow}>DISCOVER • CONNECT • GROW</Text>
        <Text style={s.heroTitle}>Everything you need.{ '\n' }All in one place.</Text>
        <Text style={s.heroBody}>Shop products, discover services, order food and find your next opportunity.</Text>
        <View style={s.searchBox}><Icon name="search" size={19} color={MUTED} /><TextInput value={search} onChangeText={setSearch} placeholder="What are you looking for?" placeholderTextColor="#8D887D" style={s.searchInput} returnKeyType="search" onSubmitEditing={() => setTab('Explore')} /><Pressable onPress={() => setTab('Explore')} style={s.searchGo}><Icon name="arrow-forward" color={INK} size={18}/></Pressable></View>
        <View style={s.heroFoot}><Text style={s.heroFootText}>Made for Ethiopia</Text><Text style={s.heroFootText}>Prices in ETB</Text></View>
      </View>
      <SectionTitle title="Explore departments" action="See all" onPress={() => setTab('Explore')} />
      <View style={s.categoryGrid}>{CATEGORIES.map(c => <Pressable key={c.name} style={s.categoryItem} onPress={() => { setCategory(c.name); setTab('Explore'); }}>
        <View style={[s.categoryIcon, { backgroundColor: c.color }]}><Icon name={c.icon as any} size={23} /></View><Text style={s.categoryName}>{c.name}</Text>
      </Pressable>)}</View>
      <SectionTitle title="Fresh on ALEGN" action="View all" onPress={() => setTab('Explore')} />
      {loading ? <ActivityIndicator color={YELLOW} style={{ margin: 25 }} /> : listings.length ? <FlatList data={listings.slice(0,6)} numColumns={2} scrollEnabled={false} keyExtractor={x => x.id} columnWrapperStyle={{ gap: 12 }} contentContainerStyle={{ gap: 12 }} renderItem={({ item }) => <View style={{ flex: 1 }}><ListingCard item={item}/></View>} /> :
        <View style={s.empty}><Icon name="storefront-outline" size={27} color="#A58A36"/><Text style={s.emptyTitle}>Your marketplace is getting ready</Text><Text style={s.emptyText}>New approved listings will appear here.</Text></View>}
      <View style={s.promo}><View style={{ flex: 1 }}><Text style={s.promoEyebrow}>CAREER OPPORTUNITIES</Text><Text style={s.promoTitle}>Find work. Hire talent.</Text><Text style={s.promoText}>Discover opportunities across Ethiopia.</Text><Pressable style={s.darkButton} onPress={() => setTab('Jobs')}><Text style={s.darkButtonText}>Explore jobs</Text><Icon name="arrow-forward" size={16} color="#fff"/></Pressable></View><Icon name="briefcase" size={53} color={YELLOW}/></View>
      <Text style={s.footerNote}>ALEGN · አለኝ  ·  Your marketplace in Ethiopia</Text>
    </ScrollView>;
  }

  function Explore() {
    return <View style={s.flexPage}>
      <Header title="Explore" subtitle="Find something you love" />
      <View style={s.exploreSearch}><Icon name="search" color={MUTED} size={19}/><TextInput value={search} onChangeText={setSearch} placeholder="Search products, categories..." style={s.searchInput}/>{search ? <Pressable onPress={() => setSearch('')}><Icon name="close-circle" color={MUTED}/></Pressable> : null}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
        {['All', ...CATEGORIES.map(x => x.name)].map(c => <Pressable key={c} onPress={() => setCategory(c)} style={[s.chip, category === c && s.chipActive]}><Text style={[s.chipText, category === c && s.chipTextActive]}>{c}</Text></Pressable>)}
      </ScrollView>
      <FlatList data={filtered} numColumns={2} keyExtractor={x => x.id} columnWrapperStyle={{ gap: 12 }} contentContainerStyle={s.listGrid} refreshing={refreshing} onRefresh={refresh} renderItem={({ item }) => <View style={{ flex: 1 }}><ListingCard item={item}/></View>} ListEmptyComponent={<View style={s.empty}><Icon name="search-outline" size={28} color="#A58A36"/><Text style={s.emptyTitle}>No listings found</Text><Text style={s.emptyText}>Try another search or category.</Text></View>} />
    </View>;
  }

  function Jobs() {
    return <View style={s.flexPage}><Header title="Jobs & careers" subtitle="Find work. Build your future." />
      <View style={s.jobsBanner}><Text style={s.promoEyebrow}>YOUR NEXT OPPORTUNITY</Text><Text style={s.jobsBannerTitle}>Your skills deserve{ '\n'}the right opportunity.</Text><Text style={s.promoText}>Explore vacancies from employers on ALEGN.</Text></View>
      <SectionTitle title="Latest opportunities" />
      <FlatList data={jobs} keyExtractor={x => x.id} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 24, gap: 10 }} refreshing={refreshing} onRefresh={refresh} renderItem={({ item }) => <JobCard job={item}/>} ListEmptyComponent={<View style={s.empty}><Icon name="briefcase-outline" size={28} color="#A58A36"/><Text style={s.emptyTitle}>No published jobs yet</Text><Text style={s.emptyText}>Approved vacancies will appear here.</Text></View>} />
    </View>;
  }

  function Saved() {
    return <View style={s.flexPage}><Header title="Saved items" subtitle="Keep your favourites close" />
      {session ? <FlatList data={savedListings} numColumns={2} keyExtractor={x => x.id} columnWrapperStyle={{ gap: 12 }} contentContainerStyle={s.listGrid} renderItem={({ item }) => <View style={{ flex: 1 }}><ListingCard item={item}/></View>} ListEmptyComponent={<View style={s.empty}><Icon name="heart-outline" size={28} color="#A58A36"/><Text style={s.emptyTitle}>Nothing saved yet</Text><Text style={s.emptyText}>Tap the heart on a listing to save it here.</Text></View>} /> :
        <View style={s.empty}><Icon name="lock-closed-outline" size={28} color="#A58A36"/><Text style={s.emptyTitle}>Sign in to save listings</Text><Text style={s.emptyText}>Keep products you like in one place.</Text><Pressable style={s.yellowButton} onPress={() => setAuthMode('signin')}><Text style={s.yellowButtonText}>Sign in</Text></Pressable></View>}
    </View>;
  }

  function Account() {
    return <ScrollView contentContainerStyle={s.page}>
      <Header title="Your account" subtitle="Manage your ALEGN profile" />
      <View style={s.accountHero}><View style={s.accountAvatar}><Text style={s.accountAvatarText}>{session ? (profile?.full_name || session.user.email || 'A').slice(0,1).toUpperCase() : 'A'}</Text></View>
        <Text style={s.accountName}>{session ? (profile?.full_name || 'ALEGN member') : 'Welcome to ALEGN'}</Text>
        <Text style={s.accountEmail}>{session?.user.email || 'Sign in to access your account'}</Text>
        {session ? <View style={s.memberPill}><Icon name="checkmark-circle" size={14} color="#247C4B"/><Text style={s.memberText}>Signed in</Text></View> : <Pressable style={s.yellowButton} onPress={() => setAuthMode('signin')}><Text style={s.yellowButtonText}>Sign in / Create account</Text></Pressable>}
      </View>
      {session ? <>
        <View style={s.menuCard}>
          <MenuRow icon="person-outline" label="Personal information" detail={profile?.phone || 'Complete your profile'} onPress={() => Alert.alert('Profile', 'Profile editing will be added in the next release.')} />
          <MenuRow icon="briefcase-outline" label="My job applications" detail="Track your applications" onPress={() => Alert.alert('Applications', 'Application tracking is coming in the next release.')} />
          <MenuRow icon="heart-outline" label="Saved listings" detail={`${saved.length} saved`} onPress={() => setTab('Saved')} />
          <MenuRow icon="help-circle-outline" label="Help & support" detail="We're here to help" onPress={() => Alert.alert('ALEGN Support', 'Email alegnservice@gmail.com')} />
        </View>
        <Pressable style={s.signOut} onPress={signOut}><Icon name="log-out-outline" color="#B53D3D"/><Text style={s.signOutText}>Sign out</Text></Pressable>
      </> : <View style={s.menuCard}><MenuRow icon="briefcase-outline" label="Jobs & careers" detail="Find your next opportunity" onPress={() => setTab('Jobs')}/><MenuRow icon="help-circle-outline" label="Help & support" detail="alegnservice@gmail.com" onPress={() => Alert.alert('ALEGN Support', 'Email alegnservice@gmail.com')}/></View>}
      <Text style={s.footerNote}>ALEGN · አለኝ  ·  Version 1.0.0</Text>
    </ScrollView>;
  }

  function MenuRow({ icon, label, detail, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; detail: string; onPress: () => void }) {
    return <Pressable style={s.menuRow} onPress={onPress}><View style={s.menuIcon}><Icon name={icon} size={20}/></View><View style={{ flex: 1 }}><Text style={s.menuLabel}>{label}</Text><Text style={s.menuDetail}>{detail}</Text></View><Icon name="chevron-forward" color="#AAA"/></Pressable>;
  }

  const tabs: { key: Tab; icon: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'Home', icon: 'home-outline', active: 'home' },
    { key: 'Explore', icon: 'search-outline', active: 'search' },
    { key: 'Jobs', icon: 'briefcase-outline', active: 'briefcase' },
    { key: 'Saved', icon: 'heart-outline', active: 'heart' },
    { key: 'Account', icon: 'person-outline', active: 'person' },
  ];

  if (!supabaseConfigured) return <SafeAreaView style={s.setup}><StatusBar barStyle="dark-content"/><Text style={s.brand}>ALEGN<Text style={s.brandAm}> አለኝ</Text></Text><Text style={s.setupTitle}>Connect your marketplace</Text><Text style={s.setupText}>Add your Supabase project URL and publishable key to mobile/.env before starting the app. Never use a service-role key in the mobile app.</Text></SafeAreaView>;

  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="dark-content" backgroundColor="#FBFAF7"/>
    {loading ? <View style={s.loading}><ActivityIndicator color={YELLOW} size="large"/><Text style={s.mutedSmall}>Loading ALEGN...</Text></View> :
      <View style={s.flexPage}>{tab === 'Home' ? <Home/> : tab === 'Explore' ? <Explore/> : tab === 'Jobs' ? <Jobs/> : tab === 'Saved' ? <Saved/> : <Account/>}</View>}
    <View style={s.tabBar}>{tabs.map(t => <Pressable key={t.key} onPress={() => setTab(t.key)} style={s.tabItem}><Icon name={tab === t.key ? t.active : t.icon} size={21} color={tab === t.key ? INK : '#918D83'}/><Text style={[s.tabLabel, tab === t.key && s.tabLabelActive]}>{t.key}</Text>{tab === t.key ? <View style={s.tabDot}/> : null}</Pressable>)}</View>

    <Modal visible={!!authMode} transparent animationType="slide" onRequestClose={() => setAuthMode(null)}>
      <KeyboardAvoidingView style={s.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setAuthMode(null)}/>
        <View style={s.modalSheet}>
          <View style={s.sheetHandle}/>
          <View style={s.modalHeader}><View><Text style={s.modalTitle}>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</Text><Text style={s.modalSubtitle}>Your ALEGN marketplace starts here.</Text></View><Pressable onPress={() => setAuthMode(null)}><Icon name="close-circle" size={25} color="#AAA"/></Pressable></View>
          {authMode === 'signup' ? <TextInput value={fullName} onChangeText={setFullName} placeholder="Full name" style={s.field}/> : null}
          <TextInput value={email} onChangeText={setEmail} placeholder="Email address" autoCapitalize="none" keyboardType="email-address" style={s.field}/>
          <TextInput value={password} onChangeText={setPassword} placeholder="Password (minimum 6 characters)" secureTextEntry style={s.field}/>
          <Pressable style={[s.yellowButton, busy && { opacity: .65 }]} onPress={submitAuth} disabled={busy}>{busy ? <ActivityIndicator color={INK}/> : <Text style={s.yellowButtonText}>{authMode === 'signup' ? 'Create account' : 'Sign in'}</Text>}</Pressable>
          <Pressable onPress={() => setAuthMode(authMode === 'signup' ? 'signin' : 'signup')} style={{ padding: 15 }}><Text style={s.switchAuth}>{authMode === 'signup' ? 'Already have an account? Sign in' : "New to ALEGN? Create an account"}</Text></Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>

    <Modal visible={!!selectedListing} transparent animationType="slide" onRequestClose={() => setSelectedListing(null)}>
      <View style={s.modalBackdrop}><Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedListing(null)}/><View style={s.detailSheet}>
        <Pressable style={s.detailClose} onPress={() => setSelectedListing(null)}><Icon name="close" size={21}/></Pressable>
        {selectedListing?.image_url ? <Image source={{ uri: selectedListing.image_url }} style={s.detailImage}/> : <View style={[s.detailImage,s.imageFallback]}><Icon name="image-outline" size={42} color="#B7AA84"/></View>}
        <Text style={s.detailCategory}>{selectedListing?.category} · {selectedListing?.city || 'Ethiopia'}</Text>
        <Text style={s.detailTitle}>{selectedListing?.title}</Text>
        <Text style={s.detailPrice}>{money(selectedListing?.price ?? null, selectedListing?.currency)}</Text>
        <Text style={s.detailDescription}>{selectedListing?.description || 'Contact the seller for more information.'}</Text>
        <Pressable style={s.yellowButton} onPress={() => { if (!session) { setSelectedListing(null); setAuthMode('signin'); } else Alert.alert('Contact seller', 'In-app seller messaging will be enabled in a later release.'); }}><Text style={s.yellowButtonText}>{session ? 'Contact seller' : 'Sign in to contact seller'}</Text></Pressable>
      </View></View>
    </Modal>

    <Modal visible={!!selectedJob} transparent animationType="slide" onRequestClose={() => setSelectedJob(null)}>
      <View style={s.modalBackdrop}><Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedJob(null)}/><View style={s.detailSheet}>
        <Pressable style={s.detailClose} onPress={() => setSelectedJob(null)}><Icon name="close" size={21}/></Pressable>
        <View style={s.jobIconLarge}><Icon name="briefcase-outline" size={27}/></View>
        <Text style={s.detailTitle}>{selectedJob?.title}</Text><Text style={s.mutedSmall}>{selectedJob?.company_name} · {selectedJob?.location}</Text>
        <Text style={s.detailDescription}>{selectedJob?.description}</Text>
        {selectedJob?.requirements ? <><Text style={s.detailCategory}>REQUIREMENTS</Text><Text style={s.detailDescription}>{selectedJob.requirements}</Text></> : null}
        <Pressable style={s.yellowButton} onPress={() => selectedJob && apply(selectedJob)}><Text style={s.yellowButtonText}>Apply for this job</Text></Pressable>
      </View></View>
    </Modal>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#FBFAF7'},flexPage:{flex:1},page:{paddingHorizontal:18,paddingBottom:28},
  header:{paddingTop:13,paddingBottom:17,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  brand:{fontSize:25,fontWeight:'900',letterSpacing:-1.5,color:INK},brandAm:{fontSize:16,fontWeight:'900',letterSpacing:0,color:'#9B7700'},
  headerSub:{fontSize:11,color:MUTED,marginTop:3},avatar:{width:39,height:39,borderRadius:14,backgroundColor:YELLOW,alignItems:'center',justifyContent:'center',overflow:'hidden'},avatarText:{fontWeight:'900',fontSize:17},avatarImg:{width:'100%',height:'100%'},
  hero:{backgroundColor:YELLOW,borderRadius:25,padding:21,marginBottom:25,overflow:'hidden'},
  heroEyebrow:{fontSize:9,fontWeight:'900',letterSpacing:1.5,color:'#514000'},heroTitle:{fontSize:31,fontWeight:'900',lineHeight:35,letterSpacing:-1.1,color:INK,marginTop:13},heroBody:{fontSize:12,lineHeight:18,color:'#50400B',marginTop:9,maxWidth:280},
  searchBox:{height:51,backgroundColor:'#fff',borderRadius:14,marginTop:19,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:8},searchInput:{flex:1,fontSize:12,color:INK,paddingVertical:9},searchGo:{width:35,height:35,borderRadius:11,backgroundColor:YELLOW,alignItems:'center',justifyContent:'center'},
  heroFoot:{flexDirection:'row',justifyContent:'space-between',marginTop:13},heroFootText:{fontSize:9,fontWeight:'800',color:'#5D4B0B'},
  sectionTitle:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:13,marginTop:3},sectionHeading:{fontSize:17,fontWeight:'900',letterSpacing:-.4,color:INK},seeAll:{fontSize:11,fontWeight:'800',color:'#8D6B00'},
  categoryGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',marginBottom:26},categoryItem:{width:'23%',alignItems:'center',marginBottom:15},categoryIcon:{width:53,height:53,borderRadius:17,alignItems:'center',justifyContent:'center',marginBottom:7},categoryName:{fontSize:10,fontWeight:'700',color:'#39362F'},
  productCard:{backgroundColor:'#fff',borderRadius:16,borderWidth:1,borderColor:'#EFEEE9',overflow:'hidden',flex:1},productImageWrap:{height:132,backgroundColor:'#F3F0E6'},productImage:{width:'100%',height:'100%',resizeMode:'cover'},imageFallback:{alignItems:'center',justifyContent:'center',backgroundColor:'#F1EBD8'},heart:{position:'absolute',right:9,top:9,width:31,height:31,borderRadius:11,backgroundColor:'#FFFFFFE8',alignItems:'center',justifyContent:'center'},productInfo:{padding:10},productTitle:{fontSize:12,fontWeight:'800',color:INK},productPrice:{fontSize:12,fontWeight:'900',color:'#8E6A00',marginTop:5},mutedSmall:{fontSize:10,color:MUTED,marginTop:5},mutedTiny:{fontSize:9,color:MUTED},
  empty:{alignItems:'center',justifyContent:'center',paddingVertical:38,paddingHorizontal:25},emptyTitle:{fontSize:15,fontWeight:'900',color:INK,marginTop:12,textAlign:'center'},emptyText:{fontSize:11,color:MUTED,textAlign:'center',lineHeight:17,marginTop:5},
  promo:{backgroundColor:INK,borderRadius:20,padding:19,marginTop:25,marginBottom:20,flexDirection:'row',alignItems:'center'},promoEyebrow:{fontSize:9,fontWeight:'900',letterSpacing:1.3,color:YELLOW},promoTitle:{fontSize:21,fontWeight:'900',color:'#fff',marginTop:7},promoText:{fontSize:11,color:'#C8C5BE',marginTop:5,lineHeight:16},darkButton:{backgroundColor:'#333',borderRadius:10,paddingVertical:10,paddingHorizontal:13,alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:9,marginTop:13},darkButtonText:{fontSize:10,fontWeight:'900',color:'#fff'},
  footerNote:{fontSize:9,color:'#AAA397',textAlign:'center',paddingVertical:18},exploreSearch:{marginHorizontal:18,marginBottom:12,height:47,backgroundColor:'#F0EEE8',borderRadius:13,paddingHorizontal:13,flexDirection:'row',alignItems:'center',gap:9},chips:{paddingHorizontal:18,paddingBottom:14,gap:8},chip:{borderWidth:1,borderColor:'#E7E4DC',borderRadius:20,paddingVertical:8,paddingHorizontal:13,backgroundColor:'#fff'},chipActive:{backgroundColor:YELLOW,borderColor:YELLOW},chipText:{fontSize:10,fontWeight:'700',color:'#68645B'},chipTextActive:{color:INK,fontWeight:'900'},listGrid:{paddingHorizontal:18,paddingBottom:25,gap:12},
  jobsBanner:{marginHorizontal:18,backgroundColor:YELLOW,borderRadius:20,padding:19,marginBottom:22},jobsBannerTitle:{fontSize:24,fontWeight:'900',lineHeight:27,marginTop:9,color:INK,letterSpacing:-.6},
  jobCard:{backgroundColor:'#fff',borderRadius:15,borderWidth:1,borderColor:'#EFEEE9',padding:14,flexDirection:'row',alignItems:'center',gap:12},jobIcon:{width:43,height:43,borderRadius:13,backgroundColor:'#FFF3C7',alignItems:'center',justifyContent:'center'},jobTitle:{fontSize:13,fontWeight:'900',color:INK},jobMeta:{flexDirection:'row',alignItems:'center',gap:9,marginTop:9},pill:{fontSize:9,color:'#6E5600',backgroundColor:'#FFF3C7',paddingVertical:5,paddingHorizontal:8,borderRadius:7,textTransform:'capitalize'},jobIconLarge:{width:56,height:56,borderRadius:17,backgroundColor:'#FFF3C7',alignItems:'center',justifyContent:'center',marginBottom:14},
  tabBar:{height:66,backgroundColor:'#fff',borderTopWidth:1,borderTopColor:'#EEECE5',flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingBottom:Platform.OS==='ios'?5:0},tabItem:{alignItems:'center',justifyContent:'center',minWidth:53,gap:3},tabLabel:{fontSize:9,color:'#969187',fontWeight:'600'},tabLabelActive:{color:INK,fontWeight:'900'},tabDot:{width:4,height:4,borderRadius:2,backgroundColor:YELLOW,marginTop:1},
  accountHero:{backgroundColor:'#fff',borderRadius:20,borderWidth:1,borderColor:'#EFEEE9',alignItems:'center',padding:22,marginBottom:16},accountAvatar:{width:67,height:67,borderRadius:23,backgroundColor:YELLOW,alignItems:'center',justifyContent:'center'},accountAvatarText:{fontSize:27,fontWeight:'900'},accountName:{fontSize:17,fontWeight:'900',marginTop:12,color:INK},accountEmail:{fontSize:11,color:MUTED,marginTop:4},memberPill:{flexDirection:'row',alignItems:'center',gap:5,marginTop:10,backgroundColor:'#EAF6EE',paddingHorizontal:10,paddingVertical:6,borderRadius:20},memberText:{fontSize:10,fontWeight:'800',color:'#247C4B'},
  menuCard:{backgroundColor:'#fff',borderRadius:18,borderWidth:1,borderColor:'#EFEEE9',paddingHorizontal:14},menuRow:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:15,borderBottomWidth:1,borderBottomColor:'#F1F0EB'},menuIcon:{width:38,height:38,borderRadius:12,backgroundColor:'#F5F2E9',alignItems:'center',justifyContent:'center'},menuLabel:{fontSize:12,fontWeight:'800',color:INK},menuDetail:{fontSize:10,color:MUTED,marginTop:3},signOut:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,marginTop:17,padding:13},signOutText:{fontSize:12,fontWeight:'800',color:'#B53D3D'},
  yellowButton:{backgroundColor:YELLOW,borderRadius:13,minHeight:47,alignItems:'center',justifyContent:'center',paddingHorizontal:16,marginTop:12},yellowButtonText:{fontSize:12,fontWeight:'900',color:INK},
  setup:{flex:1,backgroundColor:'#FBFAF7',justifyContent:'center',padding:28},setupTitle:{fontSize:22,fontWeight:'900',marginTop:25,color:INK},setupText:{fontSize:13,lineHeight:20,color:MUTED,marginTop:9},loading:{flex:1,alignItems:'center',justifyContent:'center',gap:12},
  modalBackdrop:{flex:1,backgroundColor:'#0008',justifyContent:'flex-end'},modalSheet:{backgroundColor:'#FBFAF7',borderTopLeftRadius:25,borderTopRightRadius:25,padding:22,paddingBottom:Platform.OS==='ios'?35:24},sheetHandle:{width:39,height:4,borderRadius:2,backgroundColor:'#D9D5CB',alignSelf:'center',marginBottom:19},modalHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',marginBottom:15},modalTitle:{fontSize:21,fontWeight:'900',color:INK},modalSubtitle:{fontSize:11,color:MUTED,marginTop:4},field:{height:49,borderWidth:1,borderColor:'#E5E1D7',backgroundColor:'#fff',borderRadius:12,paddingHorizontal:13,marginTop:10,fontSize:12,color:INK},switchAuth:{fontSize:11,fontWeight:'800',color:'#8D6B00',textAlign:'center'},
  detailSheet:{backgroundColor:'#FBFAF7',borderTopLeftRadius:25,borderTopRightRadius:25,padding:21,paddingBottom:Platform.OS==='ios'?35:24,maxHeight:'88%'},detailClose:{alignSelf:'flex-end',padding:5},detailImage:{width:'100%',height:190,borderRadius:17,marginBottom:15,resizeMode:'cover'},detailCategory:{fontSize:9,fontWeight:'900',letterSpacing:1,color:'#987400',marginTop:6,textTransform:'uppercase'},detailTitle:{fontSize:21,fontWeight:'900',color:INK,marginTop:8},detailPrice:{fontSize:17,fontWeight:'900',color:'#8E6A00',marginTop:8},detailDescription:{fontSize:12,lineHeight:19,color:'#625E55',marginTop:13,marginBottom:9},
});
