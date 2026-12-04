import { useEffect, useState } from 'react';
import { Home, Users, Briefcase, MessageCircle, LayoutGrid } from 'lucide-react';
import { useNav } from '../../lib/nav';
import { useBadges } from '../../lib/hooks';
import { TabBar, TabPanels } from '../../ui/TabBar';
import { AccountScreen, MessagesTab, NotificationsScreen, ThreadScreen } from '../common/Common';
import { RecruiterHome } from './Home';
import { CandidateDetail, CandidatesTab } from './Candidates';
import { JdDetailScreen, JdNew, JobsTab } from './Jobs';
import { MatchDetail, ShortlistDetail } from './Shortlists';
import { ActivityScreen, AssistantScreen, CompareScreen, MoreTab, RecruiterInterviews, RecruiterProfileScreen } from './Tools';

function RecruiterTabs() {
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
          home: <RecruiterHome />,
          candidates: <CandidatesTab />,
          jobs: <JobsTab />,
          messages: <MessagesTab />,
          more: <MoreTab />,
        }}
      />
      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: 'home', label: 'Home', icon: <Home /> },
          { key: 'candidates', label: 'Talent', icon: <Users /> },
          { key: 'jobs', label: 'Jobs', icon: <Briefcase /> },
          { key: 'messages', label: 'Chats', icon: <MessageCircle />, badge: badges.messages },
          { key: 'more', label: 'More', icon: <LayoutGrid />, badge: badges.notifications },
        ]}
      />
    </div>
  );
}

export const recruiterScreens = {
  tabs: RecruiterTabs,
  candidate: CandidateDetail,
  jdNew: JdNew,
  jdDetail: JdDetailScreen,
  shortlist: ShortlistDetail,
  match: MatchDetail,
  interviews: RecruiterInterviews,
  assistant: AssistantScreen,
  compare: CompareScreen,
  recruiterProfile: RecruiterProfileScreen,
  activity: ActivityScreen,
  thread: ThreadScreen,
  notifications: NotificationsScreen,
  account: AccountScreen,
};
