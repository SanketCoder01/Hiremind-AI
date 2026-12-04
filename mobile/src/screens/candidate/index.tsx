import { useEffect, useState } from 'react';
import { Home, Briefcase, MessageCircle, User } from 'lucide-react';
import { useNav } from '../../lib/nav';
import { useBadges } from '../../lib/hooks';
import { TabBar, TabPanels } from '../../ui/TabBar';
import { AccountScreen, MessagesTab, NotificationsScreen, ThreadScreen } from '../common/Common';
import { CandidateHome, CandidateInterviews } from './Home';
import { ApplicationDetail, ApplicationsTab } from './Applications';
import { LinksScreen, PreferencesScreen, PrivacyScreen, ProfileEdit, ProfileTab, ResumeScreen } from './Profile';
import { CollectionScreen, SkillsScreen } from './Collections';
import { AutofillScreen } from './Autofill';

function CandidateTabs() {
  const { tab, setTab } = useNav();
  const badges = useBadges(true);
  const [visited, setVisited] = useState(() => new Set([tab]));
  useEffect(() => setVisited((v) => (v.has(tab) ? v : new Set([...v, tab]))), [tab]);
  return (
    <div className="relative h-full">
      <TabPanels
        active={tab}
        visited={visited}
        panels={{
          home: <CandidateHome />,
          applications: <ApplicationsTab />,
          messages: <MessagesTab />,
          profile: <ProfileTab />,
        }}
      />
      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'home', label: 'Home', icon: <Home /> },
          { key: 'applications', label: 'Jobs', icon: <Briefcase /> },
          { key: 'messages', label: 'Chats', icon: <MessageCircle />, badge: badges.messages },
          { key: 'profile', label: 'Profile', icon: <User /> },
        ]}
      />
    </div>
  );
}

export const candidateScreens = {
  tabs: CandidateTabs,
  application: ApplicationDetail,
  interviews: CandidateInterviews,
  profileEdit: ProfileEdit,
  links: LinksScreen,
  resume: ResumeScreen,
  preferences: PreferencesScreen,
  privacy: PrivacyScreen,
  collection: CollectionScreen,
  skills: SkillsScreen,
  autofill: AutofillScreen,
  thread: ThreadScreen,
  notifications: NotificationsScreen,
  account: AccountScreen,
};
