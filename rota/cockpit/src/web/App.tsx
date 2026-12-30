import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiFetch, type AccountInfo } from './api/client';
import { CommandPalette } from './components/CommandPalette';
import { GroupDetailPage } from './pages/GroupDetailPage';
import { GroupsPage } from './pages/GroupsPage';
import { rotaNav, rotaDashboardTabs } from './navigation.js';

const hash=location.hash;
if(location.pathname==='/' && Object.hasOwn(rotaDashboardTabs,hash)) {
  location.replace('/'+location.search+hash);
} else if(hash && hash!=='#groups') {
  const oldKey=hash.slice(1);
  const oldDestination=rotaNav.find(item=>item.key===oldKey);
  if(oldDestination) location.replace(oldDestination.url);
}

export function App() {
  const { data: account } = useQuery({
    queryKey:['account'], queryFn:()=>apiFetch<AccountInfo>('/api/account'), retry:false,
  });
  const navItems=rotaNav.filter(item=>!item.owner || account?.role==='owner');
  const [selectedGroupId,setSelectedGroupId]=useState<number|null>(null);
  const [paletteOpen,setPaletteOpen]=useState(()=>new URLSearchParams(location.search).get('ara')==='1');
  const [theme,setTheme]=useState<'light'|'dark'>(() => {
    try{return localStorage.getItem('rota-reference-theme')==='light'?'light':'dark';}catch{return 'dark';}
  });
  useEffect(()=>{
    document.documentElement.dataset.theme=theme;
    try{localStorage.setItem('rota-reference-theme',theme);}catch{}
  },[theme]);
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setPaletteOpen(v=>!v);}
    };
    window.addEventListener('keydown',onKey);
    return()=>window.removeEventListener('keydown',onKey);
  },[]);
  const selectGroup=(id:number|null)=>{setSelectedGroupId(id);window.scrollTo(0,0);};
  return <>
    <header className="floating-header-wrap rota-shell-header">
      <div className="floating-header">
        <a className="brand-island" href="/"><span className="brand-mark">R</span><span><span className="brand-title">Rota</span><span className="brand-sub">Operasyon Kokpiti</span></span></a>
        <nav className="nav-island" aria-label="Ana menü">
          {navItems.filter(i=>!i.more).map(i=><a key={i.key} className={'nav-pill'+(i.key==='groups'?' active':'')} aria-current={i.key==='groups'?'page':undefined} href={i.url}>{i.label}</a>)}
        </nav>
        <div className="tools-island">
          <button type="button" className="tool-btn" title="Hızlı arama (Ctrl+K)" onClick={()=>setPaletteOpen(true)}>Ara <span className="kbd">⌘K</span></button>
          <button type="button" className="tool-btn tool-icon-btn" title={theme==='dark'?'Açık tema':'Koyu tema'} aria-label={theme==='dark'?'Açık tema':'Koyu tema'} onClick={()=>setTheme(v=>v==='dark'?'light':'dark')}>{theme==='dark'?'☀':'☾'}</button>
        </div>
      </div>
    </header>
    <CommandPalette open={paletteOpen} onClose={()=>setPaletteOpen(false)} navItems={navItems}
      onSelectTab={key=>{const target=navItems.find(i=>i.key===key);if(key==='groups')selectGroup(null);else if(target)location.assign(target.url);}}
      onSelectGroup={selectGroup} canSearchGroups={account?.role==='owner'||account?.role==='operator'} />
    <main className="content">
      <div key={selectedGroupId ?? 'groups'} className="page-enter">
        {selectedGroupId ? <GroupDetailPage groupId={selectedGroupId} onBack={()=>selectGroup(null)}/> : <GroupsPage onSelectGroup={selectGroup}/>}
      </div>
    </main>
  </>;
}
