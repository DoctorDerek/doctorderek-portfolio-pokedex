import AppContainer from "@/components/AppContainer"
import PokedexWorkspaceContent from "@/components/PokedexWorkspaceContent"
import PokedexWorkspaceNavigation from "@/components/PokedexWorkspaceNavigation"
import PokemonCatalog from "@/components/PokemonCatalog"
import PokemonDetailsPanel from "@/components/PokemonDetailsPanel"
import PokemonGraphqlSearch from "@/components/PokemonGraphqlSearch"
import type { PokemonDossier } from "@/types/pokemon"

export default function PokedexPageContent({
  id,
  pokemon,
}: {
  id: string
  pokemon: PokemonDossier | undefined
}) {
  if (!pokemon) return <div>Sorry, Pokémon #{id} not found 😔.</div>

  return (
    <AppContainer>
      <div className="flex w-full max-w-4xl flex-col gap-4 sm:gap-6">
        <PokedexWorkspaceNavigation
          name={pokemon.name}
          number={pokemon.number}
        />
        <PokedexWorkspaceContent>
          <div className="shadow-elevated grid w-full grid-cols-1 overflow-hidden rounded-lg md:h-128 md:grid-cols-[minmax(18rem,2fr)_3fr]">
            <PokemonDetailsPanel key={pokemon.id} pokemon={pokemon} />
            <PokemonCatalog currentPokemonId={Number(id)} />
          </div>
          <PokemonGraphqlSearch />
        </PokedexWorkspaceContent>
      </div>
    </AppContainer>
  )
}
