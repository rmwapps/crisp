import DeprecationNotice from "./DeprecationNotice";

/**
 * This build is deprecated.
 *
 * The Crisp subscription for this deployment has ended, so the chat widget is
 * no longer loaded. Users who still open this build only see a brand-specific
 * notice telling them to uninstall the old app package and reinstall the new
 * one from Play Store.
 */
export default function App() {
  return <DeprecationNotice />;
}
