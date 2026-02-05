'use server';

import type { Puzzle } from '@/lib/definitions';
import { getAllPokemonWithDetails } from '@/lib/pokedex';
import { shuffle } from './utils';

export async function createShopPuzzle(): Promise<Puzzle | null> {
  console.log(`--- Generating new puzzle for mode: shop ---`);
  const allPokemon = await getAllPokemonWithDetails();
  if (!allPokemon.length) {
    console.error('No Pokemon data available.');
    return null;
  }

  const targetPokemon = shuffle(allPokemon)[0];

  console.log(`[shop] Successfully generated puzzle. Target: ${targetPokemon.name}`);

  return {
    grid: [],
    rowAnswers: [],
    colAnswers: [],
    mode: 'shop',
    targetPokemon,
  };
}

