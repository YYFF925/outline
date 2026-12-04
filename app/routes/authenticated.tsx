import { observer } from "mobx-react";
import { Suspense, useEffect } from "react";
import type { RouteComponentProps } from "react-router-dom";
import { Switch, Redirect, matchPath, useHistory } from "react-router-dom";
import styled from "styled-components";
import { UserPreference } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import Error404 from "~/scenes/Errors/Error404";
import AuthenticatedLayout from "~/components/AuthenticatedLayout";
import CenteredContent from "~/components/CenteredContent";
import PlaceholderDocument from "~/components/PlaceholderDocument";
import Route from "~/components/ProfiledRoute";
import { SplitView } from "~/components/SplitView";
import WebsocketProvider from "~/components/WebsocketProvider";
import { usePortalShell } from "~/portal/PortalContext";
import { PortalBrowseScene } from "~/portal/scenes/PortalBrowseScene";
import { PortalDocumentScene } from "~/portal/scenes/PortalDocumentScene";
import { PortalHomeScene } from "~/portal/scenes/PortalHomeScene";
import { PortalSettingsScene } from "~/portal/scenes/PortalSettingsScene";
import {
  PortalArchiveScene,
  PortalDraftsScene,
  PortalTrashScene,
} from "~/portal/scenes/PortalUtilityScenes";
import useCurrentTeam from "~/hooks/useCurrentTeam";
import usePolicy from "~/hooks/usePolicy";
import useStores from "~/hooks/useStores";
import useQueryNotices from "~/hooks/useQueryNotices";
import lazy from "@shared/utils/lazyWithRetry";
import * as Scenes from "./scenes";
import {
  archivePath,
  draftsPath,
  homePath,
  searchPath,
  settingsPath,
  matchDocumentSlug as documentSlug,
  matchCollectionSlug as collectionSlug,
  trashPath,
  debugPath,
} from "~/utils/routeHelpers";
import env from "~/env";

const SettingsRoutes = lazy(() => import("./settings"));
const Debug = lazy(() => import("~/scenes/Developer/Debug"));
const Changesets = lazy(() => import("~/scenes/Developer/Changesets"));

const RedirectDocument = ({
  match,
}: RouteComponentProps<{ documentSlug: string }>) => (
  <Redirect
    to={
      match.params.documentSlug
        ? `/doc/${match.params.documentSlug}`
        : homePath()
    }
  />
);

const RedirectCollectionNew = ({
  match,
}: RouteComponentProps<{ collectionSlug: string }>) => (
  <Redirect to={`/collection/${match.params.collectionSlug}`} />
);

function PortalSearchRedirect({
  match,
}: RouteComponentProps<{ query?: string }>) {
  const portal = usePortalShell();
  const history = useHistory();
  const initialQuery = match.params.query
    ? decodeURIComponent(match.params.query)
    : "";

  useEffect(() => {
    history.replace(homePath());
    portal.openPalette(initialQuery);
  }, [history, initialQuery, portal]);

  return null;
}

function PortalNewDraftRedirect() {
  const { auth, documents } = useStores();
  const history = useHistory();

  useEffect(() => {
    let active = true;
    const defaultFullWidth = Boolean(
      auth.user?.getPreference(UserPreference.FullWidthDocuments, false)
    );
    void documents
      .create({
        title: "",
        collectionId: null,
        data: ProsemirrorDataHelper.getEmpty(),
        fullWidth: defaultFullWidth,
      })
      .then((draft) => {
        if (active) {
          history.replace(draft.path);
        }
      });
    return () => {
      active = false;
    };
  }, [auth.user, documents, history]);

  return (
    <CenteredContent>
      <PlaceholderDocument />
    </CenteredContent>
  );
}

const LegacySettingsScroll = styled.div`
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  background: var(--background);
`;

function LegacySettingsWrapper() {
  const portal = usePortalShell();
  const history = useHistory();

  useEffect(() => {
    portal.setActiveDomainId(null);
    portal.setSubbarAutoHideDocKey(null);
    portal.setPaletteContextCommand(null);
    portal.setSubbarConfig({
      visible: true,
      breadcrumbs: [
        {
          id: "home",
          label: "首页",
          onClick: () => history.push(homePath()),
        },
        {
          id: "settings",
          label: "设置",
          onClick: () => history.push(settingsPath()),
        },
        { id: "legacy-settings", label: "高级设置" },
      ],
    });
  }, [history, portal]);

  return (
    <LegacySettingsScroll>
      <SettingsRoutes />
    </LegacySettingsScroll>
  );
}

/**
 * The authenticated routes are all the routes of the application that require
 * the user to be logged in.
 */
function AuthenticatedRoutes() {
  useQueryNotices();
  const team = useCurrentTeam();
  const can = usePolicy(team);
  const history = useHistory();

  useEffect(() => {
    if (
      matchPath(history.location.pathname, {
        path: [`/doc/${documentSlug}`, `/d/${documentSlug}`],
      })
    ) {
      Scenes.preloadEditor();
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <WebsocketProvider>
      <AuthenticatedLayout>
        <Suspense
          fallback={
            <CenteredContent>
              <PlaceholderDocument />
            </CenteredContent>
          }
        >
          <SplitView>
            <Switch>
              {can.createDocument && (
                <Route
                  exact
                  path={draftsPath()}
                  component={PortalDraftsScene}
                />
              )}
              {can.createDocument && (
                <Route
                  exact
                  path={archivePath()}
                  component={PortalArchiveScene}
                />
              )}
              {can.createDocument && (
                <Route exact path={trashPath()} component={PortalTrashScene} />
              )}
              <Route path={`${homePath()}/:tab?`} component={PortalHomeScene} />
              <Redirect from="/dashboard" to={homePath()} />
              <Redirect exact from="/starred" to={homePath()} />
              <Redirect
                exact
                from="/templates"
                to={settingsPath("templates")}
              />
              <Redirect exact from="/collections/*" to="/collection/*" />
              <Route
                exact
                path={`/collection/${collectionSlug}/new`}
                component={RedirectCollectionNew}
              />
              <Route
                exact
                path={`/collection/${collectionSlug}/overview/edit`}
                component={PortalBrowseScene}
              />
              <Route
                exact
                path={`/collection/${collectionSlug}/:tab?`}
                component={PortalBrowseScene}
              />
              <Route exact path="/doc/new" component={PortalNewDraftRedirect} />
              <Route
                exact
                path={`/d/${documentSlug}`}
                component={RedirectDocument}
              />
              <Route
                exact
                path={`/doc/${documentSlug}/history/:revisionId?`}
                component={PortalDocumentScene}
              />
              <Route
                exact
                path={`/doc/${documentSlug}/edit`}
                component={PortalDocumentScene}
              />
              <Route
                path={`/doc/${documentSlug}`}
                component={PortalDocumentScene}
              />
              <Route
                exact
                path={`${searchPath()}/:query?`}
                component={PortalSearchRedirect}
              />
              {env.isDevelopment && (
                <Route exact path={debugPath()} component={Debug} />
              )}
              {env.isDevelopment && (
                <Route
                  exact
                  path={`${debugPath()}/changesets`}
                  component={Changesets}
                />
              )}
              <Route exact path="/404" component={Error404} />
              <Route
                exact
                path={settingsPath()}
                component={PortalSettingsScene}
              />
              <Route
                path={`${settingsPath()}/:subpath+`}
                component={LegacySettingsWrapper}
              />
              <Route component={Error404} />
            </Switch>
          </SplitView>
        </Suspense>
      </AuthenticatedLayout>
    </WebsocketProvider>
  );
}

export default observer(AuthenticatedRoutes);
