import type { Route } from './routes.ts';
import type { PageComponent } from './pages/load.ts';
import { Layout } from './components/Layout.tsx';

// Page comes from loadPage(route). The builder and the labs are full screen apps with their own top bar and main.
export function App({ route, Page }: { route: Route; Page: PageComponent }) {
  if (route.kind === 'builder' || route.kind === 'lab') return <Page />;
  return (
    <Layout route={route}>
      <Page />
    </Layout>
  );
}
