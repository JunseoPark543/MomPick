-- upload-used-photo 배포 후 적용한다. 기존 사진 열람과 자기 사진 삭제는 유지한다.
drop policy "회원은 자기 폴더에 매물 사진 올리기" on storage.objects;
update storage.buckets set allowed_mime_types = array['image/jpeg'], file_size_limit=5242880
  where id='used-images';
