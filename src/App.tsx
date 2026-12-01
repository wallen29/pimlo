import { HashRouter, Route, Routes } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { expiringSoon } from './domain/pantry';
import { today } from './domain/week';
import { useShoppingList } from './useShoppingList';
import { TabBar } from './components/ui';
import RecipesPage from './pages/RecipesPage';
import RecipeDetailPage from './pages/RecipeDetailPage';
import RecipeEditPage from './pages/RecipeEditPage';
import WeekPage from './pages/WeekPage';
import ShoppingPage from './pages/ShoppingPage';
import SettingsPage from './pages/SettingsPage';
import PantryPage from './pages/PantryPage';

function Shell() {
  const sections = useShoppingList()?.sections;
  const checked = useLiveQuery(async () => new Set((await db.checked.toArray()).map((c) => c.id)), []);
  const remaining = sections && checked ? sections.flatMap((s) => s.lines).filter((l) => !checked.has(l.id)).length : 0;
  const pantry = useLiveQuery(() => db.pantry.toArray(), []);
  const expiring = pantry ? expiringSoon(pantry, today()).length : 0;
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<RecipesPage />} />
        <Route path="/recette/nouvelle" element={<RecipeEditPage />} />
        <Route path="/recette/:id" element={<RecipeDetailPage />} />
        <Route path="/recette/:id/modifier" element={<RecipeEditPage />} />
        <Route path="/semaine" element={<WeekPage />} />
        <Route path="/courses" element={<ShoppingPage />} />
        <Route path="/placard" element={<PantryPage />} />
        <Route path="/reglages" element={<SettingsPage />} />
        <Route path="*" element={<RecipesPage />} />
      </Routes>
      <TabBar shoppingCount={remaining} pantryCount={expiring} />
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
