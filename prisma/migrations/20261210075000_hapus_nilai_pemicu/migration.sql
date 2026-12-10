-- Menghapus kolom nilai_pemicu pada kategori_asesmen karena kondisi pemicu ya_tidak dinamis tidak digunakan.
ALTER TABLE `kategori_asesmen` DROP COLUMN `nilai_pemicu`;
