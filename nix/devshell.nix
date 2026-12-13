{ self, inputs, ... }:
{
  perSystem =
    { pkgs, ... }:
    {
      devShells.default =
        with pkgs;
        mkShell {
          packages = [
            statix
            nixd
            nixfmt

            bun
            inputs.bun2nix.packages.${pkgs.stdenv.hostPlatform.system}.bun2nix
            typescript-language-server
            prettierd
            svelte-language-server
            tailwindcss-language-server
            nodejs

            plantuml
            trdsql
            sqlite

            typst
            tinymist
            typstyle

            black
            pyright
            (python3.withPackages (
              ps: with ps; [
                aiosqlite
                pandas
                httpx
                matplotlib
                numpy
                scipy

                jupyter
                jupyterlab
                ipykernel
              ]
            ))
          ];
        };
    };
}
