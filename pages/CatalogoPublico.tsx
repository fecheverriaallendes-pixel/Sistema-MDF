import React from 'react';
import { useStore } from '../store/GlobalContext';
import CatalogoVista from './CatalogoVista';

export default function CatalogoPublico() {
  const { stock } = useStore();
  return <CatalogoVista stock={stock} />;
}
