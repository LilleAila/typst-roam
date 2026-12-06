{ self, ... }:
{
  perSystem =
    { pkgs, system, ... }:
    {
      devShells.default =
        with pkgs;
        mkShell {
          packages = [
            statix
            nixd
            nixfmt

            bun
            typescript-language-server
            prettierd
            svelte-language-server
            tailwindcss-language-server
            nodejs

            plantuml
            trdsql
            sqlite

            self.packages.${system}.typstWrapped
            self.packages.${system}.tinymistWrapped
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
