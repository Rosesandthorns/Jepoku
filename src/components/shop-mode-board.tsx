
'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import Image from 'next/image';
import type { Puzzle } from '@/lib/definitions';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Coins, HelpCircle, Loader2 } from 'lucide-react';

const STARTING_TOKENS = 200;
const TOKENS_PER_GUESS = 5;
const TOKENS_ON_CORRECT = 300;
const TOKENS_STORAGE_KEY = 'jepoku.shop.tokens';

type ShopClueKey =
  | 'type1'
  | 'type2'
  | 'move1'
  | 'move2'
  | 'move3'
  | 'ability'
  | 'generation'
  | 'eggGroup'
  | 'evolutionStatus'
  | 'bst';

type StatKey = 'hp' | 'attack' | 'defense' | 'specialAttack' | 'specialDefense' | 'speed';

const SHOP_COSTS: Record<ShopClueKey, number> = {
  type1: 20,
  type2: 30,
  move1: 15,
  move2: 15,
  move3: 15,
  ability: 150,
  generation: 50,
  eggGroup: 10,
  evolutionStatus: 25,
  bst: 40,
};

const STAT_COST = 15;

const generationToIdMap: { [key: string]: number } = {
  Kanto: 1,
  Johto: 2,
  Hoenn: 3,
  Sinnoh: 4,
  Unova: 5,
  Kalos: 6,
  Alola: 7,
  Galar: 8,
  Paldea: 9,
};

function formatString(str: string): string {
  if (!str) return 'N/A';
  return str
    .split('-')
    .map(s => s.charAt(0).toUpperCase() + s.slice(1))
    .join(' ');
}

function computeEvolutionStatus(puzzle: Puzzle): string {
  const mon = puzzle.targetPokemon;
  if (!mon) return 'N/A';
  if (mon.canEvolve) return 'Can Evolve';
  if (mon.isFinalEvolution) return 'Final Evolution';
  return 'Does Not Evolve';
}

function computeBst(puzzle: Puzzle): number {
  const mon = puzzle.targetPokemon;
  if (!mon) return 0;
  return Object.values(mon.stats).reduce((a, b) => a + b, 0);
}

function readStoredTokens(): number | null {
  try {
    const raw = localStorage.getItem(TOKENS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return null;
    return Math.max(0, Math.floor(parsed));
  } catch {
    return null;
  }
}

function storeTokens(tokens: number) {
  try {
    localStorage.setItem(TOKENS_STORAGE_KEY, String(tokens));
  } catch {
    // ignore
  }
}

interface ShopModeBoardProps {
  getPuzzleAction: (mode: 'shop') => Promise<Puzzle | null>;
  getPokemonNamesAction: () => Promise<{ value: string; label: string }[]>;
}

export function ShopModeBoard({ getPuzzleAction, getPokemonNamesAction }: ShopModeBoardProps) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [pokemonNames, setPokemonNames] = useState<{ value: string; label: string }[]>([]);

  const [tokens, setTokens] = useState<number>(STARTING_TOKENS);
  const [gameState, setGameState] = useState<'playing' | 'won' | 'lost'>('playing');

  const [guess, setGuess] = useState('');
  const [purchasedClues, setPurchasedClues] = useState<
    { label: string; value: string; cost: number; key: string }[]
  >([]);
  const [purchasedKeys, setPurchasedKeys] = useState<Set<ShopClueKey>>(new Set());
  const [purchasedStats, setPurchasedStats] = useState<Set<StatKey>>(new Set());
  const [selectedStat, setSelectedStat] = useState<StatKey>('hp');

  const [shopRandomMoves, setShopRandomMoves] = useState<string[]>([]);
  const [shopRandomAbility, setShopRandomAbility] = useState<string>('N/A');
  const [shopRandomEggGroup, setShopRandomEggGroup] = useState<string>('None');

  const [isPending, startTransition] = useTransition();

  const resetRoundState = useCallback(() => {
    setGameState('playing');
    setGuess('');
    setPurchasedClues([]);
    setPurchasedKeys(new Set());
    setPurchasedStats(new Set());
    setSelectedStat('hp');
  }, []);

  const hydrateRoundRandoms = useCallback((nextPuzzle: Puzzle) => {
    const mon = nextPuzzle.targetPokemon;
    if (!mon) return;

    const moves = [...mon.moves];
    for (let i = moves.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [moves[i], moves[j]] = [moves[j], moves[i]];
    }
    setShopRandomMoves(moves.slice(0, 3));

    const abilities = [...mon.abilities];
    for (let i = abilities.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [abilities[i], abilities[j]] = [abilities[j], abilities[i]];
    }
    setShopRandomAbility(abilities[0] ? formatString(abilities[0]) : 'N/A');

    const eggGroups = [...mon.eggGroups];
    for (let i = eggGroups.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [eggGroups[i], eggGroups[j]] = [eggGroups[j], eggGroups[i]];
    }
    setShopRandomEggGroup(eggGroups[0] ? formatString(eggGroups[0]) : 'None');
  }, []);

  const fetchPuzzle = useCallback(() => {
    startTransition(async () => {
      const nextPuzzle = await getPuzzleAction('shop');
      if (!nextPuzzle) return;
      setPuzzle(nextPuzzle);
      hydrateRoundRandoms(nextPuzzle);
      resetRoundState();
    });
  }, [getPuzzleAction, hydrateRoundRandoms, resetRoundState]);

  const startNewRun = useCallback(() => {
    setTokens(STARTING_TOKENS);
    fetchPuzzle();
  }, [fetchPuzzle]);

  useEffect(() => {
    getPokemonNamesAction().then(setPokemonNames);
    fetchPuzzle();
  }, [fetchPuzzle, getPokemonNamesAction]);

  useEffect(() => {
    const stored = readStoredTokens();
    if (stored !== null) setTokens(stored);
  }, []);

  useEffect(() => {
    storeTokens(tokens);
  }, [tokens]);

  useEffect(() => {
    if (gameState !== 'playing') return;
    if (tokens < TOKENS_PER_GUESS) setGameState('lost');
  }, [gameState, tokens]);

  const canSpend = (amount: number) => gameState === 'playing' && tokens >= amount;

  const addPurchasedClue = (key: ShopClueKey, label: string, value: string) => {
    const cost = SHOP_COSTS[key];
    setTokens(prev => prev - cost);
    setPurchasedKeys(prev => new Set(prev).add(key));
    setPurchasedClues(prev => [...prev, { key, label, value, cost }]);
  };

  const buyClue = (key: ShopClueKey) => {
    if (!puzzle?.targetPokemon) return;
    if (purchasedKeys.has(key)) return;
    const cost = SHOP_COSTS[key];
    if (!canSpend(cost)) return;

    const mon = puzzle.targetPokemon;
    switch (key) {
      case 'type1':
        addPurchasedClue(key, 'Type 1', formatString(mon.types[0]));
        return;
      case 'type2':
        addPurchasedClue(key, 'Type 2', mon.types[1] ? formatString(mon.types[1]) : 'None');
        return;
      case 'move1':
        addPurchasedClue(key, 'Random Move 1', shopRandomMoves[0] ? formatString(shopRandomMoves[0]) : 'N/A');
        return;
      case 'move2':
        addPurchasedClue(key, 'Random Move 2', shopRandomMoves[1] ? formatString(shopRandomMoves[1]) : 'N/A');
        return;
      case 'move3':
        addPurchasedClue(key, 'Random Move 3', shopRandomMoves[2] ? formatString(shopRandomMoves[2]) : 'N/A');
        return;
      case 'ability':
        addPurchasedClue(key, 'Possible Ability', shopRandomAbility);
        return;
      case 'generation': {
        const genId = generationToIdMap[mon.region] || 0;
        const value = genId ? `Gen ${genId} (${mon.region})` : mon.region || 'Unknown';
        addPurchasedClue(key, 'Generation', value);
        return;
      }
      case 'eggGroup':
        addPurchasedClue(key, 'Egg Group', shopRandomEggGroup);
        return;
      case 'evolutionStatus':
        addPurchasedClue(key, 'Evolution Status', computeEvolutionStatus(puzzle));
        return;
      case 'bst':
        addPurchasedClue(key, 'BST', computeBst(puzzle).toString());
        return;
    }
  };

  const buyStat = () => {
    if (!puzzle?.targetPokemon) return;
    if (purchasedStats.has(selectedStat)) return;
    if (!canSpend(STAT_COST)) return;

    const labelMap: Record<StatKey, string> = {
      hp: 'HP',
      attack: 'Attack',
      defense: 'Defense',
      specialAttack: 'Sp. Atk',
      specialDefense: 'Sp. Def',
      speed: 'Speed',
    };

    const statValue = puzzle.targetPokemon.stats[selectedStat];
    setTokens(prev => prev - STAT_COST);
    setPurchasedStats(prev => new Set(prev).add(selectedStat));
    setPurchasedClues(prev => [
      ...prev,
      { key: `stat:${selectedStat}`, label: labelMap[selectedStat], value: String(statValue), cost: STAT_COST },
    ]);
  };

  const canGuess = gameState === 'playing' && !!guess && tokens >= TOKENS_PER_GUESS;

  const handleGuess = () => {
    if (!puzzle?.targetPokemon) return;
    if (!guess) return;
    if (tokens < TOKENS_PER_GUESS) return;

    setTokens(prev => prev - TOKENS_PER_GUESS);

    if (guess.toLowerCase() === puzzle.targetPokemon.name.toLowerCase()) {
      setTokens(prev => prev + TOKENS_ON_CORRECT);
      setGameState('won');
      return;
    }

    setGuess('');
  };

  const title = 'Shop Mode';
  const helpText =
    'Start with 200 tokens. Each guess costs 5 tokens. Buy info about the current Pokémon using tokens. A correct guess awards 300 tokens for the next round.';

  const isFinished = gameState !== 'playing';

  const endReason = useMemo(() => {
    if (gameState !== 'lost') return null;
    if (tokens < TOKENS_PER_GUESS) return 'Out of tokens!';
    return 'Game over!';
  }, [gameState, tokens]);

  if (isPending || !puzzle) {
    return (
      <Card className="text-center">
        <CardHeader>
          <CardTitle className="flex items-center justify-center gap-2">
            <Loader2 className="animate-spin" />
            Preparing {title}
          </CardTitle>
          <CardDescription>Getting a secret Pokémon ready for you to guess.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { targetPokemon } = puzzle;

  return (
    <TooltipProvider>
      <Card className="w-full max-w-3xl mx-auto border-gray-700 bg-gray-800/50 text-white">
        <CardHeader>
          <div className="flex justify-between items-start gap-4">
            <div>
              <CardTitle className="text-2xl">{title}</CardTitle>
              <CardDescription className="text-gray-300 mt-1">
                Spend tokens to buy clues, then guess the Pokémon before you run out of tokens.
              </CardDescription>
            </div>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-gray-300 hover:text-white hover:bg-gray-700"
                >
                  <HelpCircle className="h-6 w-6" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{helpText}</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="flex items-center gap-2 font-mono text-lg">
            <Coins className="h-5 w-5" />
            <span>{tokens}</span>
          </div>

          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Shop</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <Button
                variant="secondary"
                onClick={() => buyClue('type1')}
                disabled={purchasedKeys.has('type1') || !canSpend(SHOP_COSTS.type1)}
              >
                Type 1 ({SHOP_COSTS.type1})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('type2')}
                disabled={purchasedKeys.has('type2') || !canSpend(SHOP_COSTS.type2)}
              >
                Type 2 ({SHOP_COSTS.type2})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('generation')}
                disabled={purchasedKeys.has('generation') || !canSpend(SHOP_COSTS.generation)}
              >
                Generation ({SHOP_COSTS.generation})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('eggGroup')}
                disabled={purchasedKeys.has('eggGroup') || !canSpend(SHOP_COSTS.eggGroup)}
              >
                Egg Group ({SHOP_COSTS.eggGroup})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('evolutionStatus')}
                disabled={purchasedKeys.has('evolutionStatus') || !canSpend(SHOP_COSTS.evolutionStatus)}
              >
                Evolution ({SHOP_COSTS.evolutionStatus})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('bst')}
                disabled={purchasedKeys.has('bst') || !canSpend(SHOP_COSTS.bst)}
              >
                BST ({SHOP_COSTS.bst})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('move1')}
                disabled={purchasedKeys.has('move1') || !canSpend(SHOP_COSTS.move1)}
              >
                Move 1 ({SHOP_COSTS.move1})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('move2')}
                disabled={purchasedKeys.has('move2') || !canSpend(SHOP_COSTS.move2)}
              >
                Move 2 ({SHOP_COSTS.move2})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('move3')}
                disabled={purchasedKeys.has('move3') || !canSpend(SHOP_COSTS.move3)}
              >
                Move 3 ({SHOP_COSTS.move3})
              </Button>
              <Button
                variant="secondary"
                onClick={() => buyClue('ability')}
                disabled={purchasedKeys.has('ability') || !canSpend(SHOP_COSTS.ability)}
                className="sm:col-span-2"
              >
                Possible Ability ({SHOP_COSTS.ability})
              </Button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 items-stretch">
              <Select value={selectedStat} onValueChange={(v: StatKey) => setSelectedStat(v)} disabled={isFinished}>
                <SelectTrigger className="bg-gray-900/60 border-gray-700 text-white">
                  <SelectValue placeholder="Pick a stat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hp">HP</SelectItem>
                  <SelectItem value="attack">Attack</SelectItem>
                  <SelectItem value="defense">Defense</SelectItem>
                  <SelectItem value="specialAttack">Sp. Atk</SelectItem>
                  <SelectItem value="specialDefense">Sp. Def</SelectItem>
                  <SelectItem value="speed">Speed</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="secondary"
                onClick={buyStat}
                disabled={purchasedStats.has(selectedStat) || !canSpend(STAT_COST)}
                className="sm:w-56"
              >
                Buy Stat ({STAT_COST})
              </Button>
            </div>
          </div>

          {purchasedClues.length > 0 ? (
            <div className="space-y-3">
              <h3 className="text-lg font-semibold">Purchased Info</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {purchasedClues.map((clue, index) => (
                  <div key={`${clue.key}-${index}`} className="p-3 bg-gray-700/50 rounded-lg">
                    <p className="text-sm text-gray-400 flex justify-between gap-3">
                      <span>{clue.label}</span>
                      <span className="font-mono">-{clue.cost}</span>
                    </p>
                    <p className="text-lg font-semibold">{clue.value}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-4 bg-gray-700/20 rounded-lg text-gray-300">
              Buy clues above to reveal information about the Pokémon.
            </div>
          )}

          {isFinished && targetPokemon && (
            <div className="p-4 bg-gray-900/70 rounded-lg flex flex-col sm:flex-row items-center gap-6">
              <div className="relative w-32 h-32 flex-shrink-0">
                <Image
                  src={targetPokemon.spriteUrl}
                  alt={targetPokemon.name}
                  fill
                  sizes="128px"
                  className="object-contain"
                />
              </div>
              <div className="text-center sm:text-left">
                <p className="text-lg text-gray-300">The Pokémon was:</p>
                <p className="text-3xl font-bold capitalize">{targetPokemon.name.replace('-', ' ')}</p>
              </div>
            </div>
          )}
        </CardContent>

        <CardFooter>
          <div className="w-full space-y-4">
            {isFinished ? (
              <div className="text-center space-y-3">
                <p className="text-3xl font-bold">
                  {gameState === 'won' ? 'You got it!' : endReason}
                </p>
                <div className="flex flex-col sm:flex-row gap-2 justify-center">
                  {gameState === 'won' ? (
                    <Button onClick={fetchPuzzle} size="lg">
                      Next Pokémon
                    </Button>
                  ) : (
                    <Button onClick={startNewRun} size="lg">
                      Try Again (200 tokens)
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setTokens(STARTING_TOKENS)} size="lg">
                    Reset Tokens
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <Combobox
                  options={pokemonNames}
                  value={guess}
                  onChange={setGuess}
                  placeholder={`Guess a Pokémon (-${TOKENS_PER_GUESS})...`}
                  searchPlaceholder="Search Pokémon..."
                  noResultsMessage="No Pokémon found."
                  disabled={isFinished}
                />
                <Button onClick={handleGuess} disabled={!canGuess} className="sm:w-auto">
                  Submit Guess
                </Button>
              </div>
            )}
          </div>
        </CardFooter>
      </Card>
    </TooltipProvider>
  );
}
