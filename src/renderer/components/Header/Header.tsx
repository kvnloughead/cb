import { NavLink } from 'react-router-dom';

import CommandPalette from '../CommandPalette/CommandPalette';
import './Header.css';

type PropType = {
  title: string;
};

export default function Header({ title }: PropType) {
  return (
    <header className="header">
      <h1 aria-label="cb">{title}</h1>
      <CommandPalette />
      <nav>
        <NavLink to="/">Snippets</NavLink>
        <NavLink to="/clipboard-history">History</NavLink>
      </nav>
    </header>
  );
}
