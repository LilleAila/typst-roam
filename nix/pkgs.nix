{ inputs, ... }:
{
  perSystem =
    { pkgs, ... }:
    {
      packages = rec {
        default = typst-roam;

        typst-roam =
          pkgs.callPackage
            (
              {
                bun2nix,
                stdenv,
                curl,
                ...
              }:
              let
                bun2nix' = bun2nix.packages.${stdenv.hostPlatform.system}.bun2nix;
                basePackage = bun2nix'.writeBunApplication {
                  packageJson = ./../package.json;
                  src = ./..;
                  bunDeps = bun2nix'.fetchBunDeps {
                    bunNix = ./_bun.nix;
                  };

                  runtimeInputs = [
                    curl
                  ];

                  buildPhase = ''
                    bun run build
                  '';

                  # NOTE: not bundling backend as of right now, instead start points directly to src
                  startScript = ''
                    bun run start
                  '';
                };
              in
              basePackage
            )
            {
              inherit (inputs) bun2nix;
            };
      };
    };
}
