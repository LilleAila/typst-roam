{ self, lib, ... }: {
  perSystem =
    { pkgs, system, ... }:
    let
      localTypstPkgs = pkgs.linkFarm "typst-local-packages" (
        map
          (drv: {
            name = "local/${drv.pname}/${drv.version}";
            path = drv;
          })
          [
            self.packages.${system}.typstLib
          ]
      );
    in
    {
      packages = {
        typstLib = pkgs.stdenv.mkDerivation {
          pname = "notes-lib";
          version = "0.1.0";
          src = ./../typst-lib;
          installPhase = ''
            mkdir -p $out
            cp -r typst.toml src $out/
          '';
        };

        typstWrapped =
          pkgs.runCommand "typst-wrapped"
            {
              nativeBuildInputs = [ pkgs.makeWrapper ];
              meta.mainProgram = "typst";
            }
            ''
              mkdir -p $out/bin
              makeWrapper ${lib.getExe pkgs.typst} $out/bin/typst \
                --set TYPST_PACKAGE_PATH "${localTypstPkgs}"
            '';

        tinymistWrapped =
          pkgs.runCommand "tinymist-wrapped"
            {
              nativeBuildInputs = [ pkgs.makeWrapper ];
              meta.mainProgram = "tinymist";
            }
            ''
              mkdir -p $out/bin
              makeWrapper ${lib.getExe pkgs.tinymist} $out/bin/tinymist \
                --set TYPST_PACKAGE_PATH "${localTypstPkgs}"
            '';
      };
    };
}
