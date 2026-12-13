# 64 Squares

[Play 64 Squares online](https://vveselov.github.io/CustomChess/), or open `index.html` in a browser to play locally. The JavaScript app needs no installation and can run offline.

Use the language selector in the header to switch between **English** and **Русский**. The board and move history stay in place, and your browser remembers the choice.

Open **Video Guide** for a walkthrough of image import, manual setup, computer play, and sharing. The player offers English and Russian narration with matching captions.

## Manual position setup

Select **Set Up Position Manually** to open an empty board. Choose a white or black piece from the palette and select a square. **Use Current Position** copies the position from the current game. To clear a square, choose **Remove Piece**, right-click the square, or press **Delete** while it has focus. Choose the side to move and select **Play This Position**.

## Import a puzzle from an image

1. Select **Choose Image** or drag an image onto the upload area.
2. If the grid is misaligned, mark two opposite corners of the board. The app estimates the board's orientation from the piece placement. Use **Black at Bottom** to correct it if needed.
3. Check every piece against the source image. To make a correction, choose a piece from the palette and select its square. Use **Remove Piece** to clear a square.
4. Choose the side to move. To set castling rights or an en passant square, expand **Position in FEN** and edit the FEN.
5. Select **Play This Position**.

The app recognizes pieces by comparing silhouettes in the browser and ignores bright red markings. Clear, straight-on diagrams with even squares work best. Accuracy depends on the piece design, contrast, and crop. When exactly one king is in check, the app suggests that side to move. Changing the piece placement clears castling rights and the en passant square.

## Play

Choose **Analyze Both Sides** to make moves for both colors. To play against the computer, choose your color under **Opponent**. The computer searches for its moves locally. **New Game** restores the starting position. The app automatically draws the game by threefold repetition or the 50-move rule.

## Share a position

Select **Share** above the board or in the position editor, then select **Copy Link**. The link opens a new game with the same piece placement, side to move, castling rights, and en passant square. Sharing a position begins a fresh move history.
