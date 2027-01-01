# Notices

## Dataset
Sprites, captions and subject names come from
[`Angais/pixel-art-atlas-1.4m`](https://huggingface.co/datasets/Angais/pixel-art-atlas-1.4m),
released under CC0 1.0 (<https://creativecommons.org/publicdomain/zero/1.0/>) to the extent of the rights
Angais can waive. The sprites are AI-generated outputs (Krea 2 Turbo and a pixel art LoRA).
See the dataset card for its provenance notes. This project is not affiliated with Angais or Krea.

## Fonts
- Silkscreen, SIL Open Font License 1.1 (`silkscreen-OFL.txt`).
- Pixelify Sans, SIL Open Font License 1.1 (`pixelify-sans-OFL.txt`).

## Pre-computed term vectors
`static/data/vec-*.bin` were derived offline from five open text encoders:
- BAAI/bge-base-en-v1.5 and BAAI/bge-large-en-v1.5 (MIT)
- thenlper/gte-base (MIT)
- sentence-transformers/all-mpnet-base-v2 (Apache-2.0)
- mixedbread-ai/mxbai-embed-large-v1 (Apache-2.0)

The general English word list comes from the vocabulary of minishlab/potion-base-32M (MIT).

## Logo
The Hugging Face logo is a trademark of Hugging Face, Inc., used here to link to the dataset.
